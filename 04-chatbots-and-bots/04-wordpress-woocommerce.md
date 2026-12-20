# 04. WordPress and WooCommerce Chatbots

A large share of the web runs on WordPress, and a large share of your existing client base probably does too. Being able to add a competent AI layer to a WooCommerce store without rebuilding it is directly billable work.

## What clients actually want

In rough order of how often it comes up:

1. **Support bot over their content**: products, policies, FAQs, blog posts
2. **Order status and tracking**, which is a tool, not retrieval
3. **Product finder**, natural language to filtered product search
4. **Content generation**: product descriptions, meta descriptions, blog drafts
5. **Review summarisation** across a product's reviews
6. **Abandoned cart messaging** with personalised copy
7. **Internal admin assistant** for the store manager

Items 1 to 3 together are the standard "AI for my store" project. Scope it as that.

## Architecture

Do not run model calls inside WordPress page loads. The pattern that works:

```mermaid
flowchart LR
    subgraph WP["WordPress site"]
        subgraph PL["Lightweight plugin"]
            W["Chat widget, front end, lazy loaded"]
            REST["REST endpoints, nonce protected, rate limited"]
            HK["Content sync hooks: post save, product save, policy update"]
            AS["Action Scheduler jobs for background work"]
        end
    end
    subgraph SVC["Your AI service: Node or Laravel, outside WordPress"]
        ING["Ingestion and index"]
        RG["Retrieval and generation"]
        TL["Tools: order lookup, product search, stock check"]
        LOG["Logging, cost tracking, evals"]
    end
    W --> REST
    REST -->|"server to server key"| RG
    HK --> AS
    AS --> ING
    RG --> TL
    RG --> LOG
```

Reasons: WordPress hosting is often shared and slow, PHP FPM workers are precious, and you want the AI service reusable across clients rather than entangled with one site's plugin stack.

The exception is a small site where you are shipping a self contained plugin as a product. Then everything is in PHP, every call is queued through Action Scheduler, and you accept the constraints.

## Content ingestion from WordPress

Sources worth indexing:

- Published posts and pages, cleaned of shortcodes and blocks markup
- Products: title, description, short description, attributes, categories
- Product variations, if they differ meaningfully
- FAQ custom post types
- Policy pages: shipping, returns, privacy, terms
- Approved reviews, if the client wants the bot to reference them

What to exclude: drafts, private posts, revisions, auto drafts, and anything behind a membership paywall unless you are also implementing permission scoped retrieval.

Keep it in sync with hooks:

```php
<?php

add_action('save_post', function (int $post_id, \WP_Post $post, bool $update): void {
    if (wp_is_post_revision($post_id) || wp_is_post_autosave($post_id)) {
        return;
    }
    if ($post->post_status !== 'publish') {
        // unpublished content must be removed from the index
        as_enqueue_async_action('aiops_deindex_post', [$post_id], 'aiops');
        return;
    }
    if (!in_array($post->post_type, ['post', 'page', 'product', 'faq'], true)) {
        return;
    }

    as_enqueue_async_action('aiops_index_post', [$post_id], 'aiops');
}, 10, 3);

add_action('before_delete_post', function (int $post_id): void {
    as_enqueue_async_action('aiops_deindex_post', [$post_id], 'aiops');
});

add_action('woocommerce_update_product', function (int $product_id): void {
    as_enqueue_async_action('aiops_index_product', [$product_id], 'aiops');
});
```

The `save_post` callback above makes these decisions, in this order:

```mermaid
flowchart TD
    A["save_post fires"] --> B{"Revision or autosave?"}
    B -->|yes| X["Do nothing"]
    B -->|no| C{"Status is publish?"}
    C -->|no| D["Enqueue aiops_deindex_post"]
    C -->|yes| E{"Type is post, page, product, or faq?"}
    E -->|no| X
    E -->|yes| F["Enqueue aiops_index_post"]
    G["before_delete_post fires"] --> D
    H["woocommerce_update_product fires"] --> I["Enqueue aiops_index_product"]
```

> [!WARNING]
> Saving one product in the admin fires both `save_post` and `woocommerce_update_product`, so the product is embedded twice, and a bulk edit of 500 products queues 1,000 jobs. Pass `true` as the fourth (`$unique`) argument to `as_enqueue_async_action`, and make the index job skip work when a hash of the cleaned content has not changed. `woocommerce_update_product` also fires for draft products, so check the status again inside the index job.

Deindexing on unpublish and delete is the step people forget, and it produces the worst bug class: a bot confidently quoting a policy the client removed six months ago.

Strip block comments, shortcodes, and HTML before sending content for embedding:

```php
<?php

function aiops_clean_content(string $html): string
{
    $text = do_shortcode($html);
    $text = preg_replace('/<!--\s*\/?wp:.*?-->/s', '', $text) ?? $text;
    $text = wp_strip_all_tags($text);
    $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    return trim(preg_replace('/\s+/u', ' ', $text) ?? $text);
}
```

## Order lookup as a tool

Orders belong in a tool, not in the vector index. Embedding order data is both a privacy problem and a correctness problem.

```php
<?php

final class OrderStatusTool
{
    /** @return array<string,mixed> */
    public function handle(string $orderNumber, ?int $authenticatedUserId): array
    {
        $order = wc_get_order($orderNumber);

        if (!$order) {
            return ['error' => 'Order not found', 'hint' => 'Ask the customer to confirm the order number.'];
        }

        // Authorise against the logged in user, never against a parameter from the model.
        if ($authenticatedUserId === null || (int) $order->get_customer_id() !== $authenticatedUserId) {
            return ['error' => 'Not authorised', 'hint' => 'Ask the customer to log in, then try again.'];
        }

        return [
            'number'   => $order->get_order_number(),
            'status'   => $order->get_status(),
            'total'    => $order->get_formatted_order_total(),
            'placed'   => $order->get_date_created()?->date('Y-m-d'),
            'items'    => array_values(array_map(
                static fn ($item) => ['name' => $item->get_name(), 'qty' => $item->get_quantity()],
                $order->get_items(),
            )),
            'tracking' => $order->get_meta('_tracking_number') ?: null,
        ];
    }
}
```

For guest orders, require order number plus billing email as a weak verification, and rate limit hard. Never let the bot confirm an order exists without verification, because that is an enumeration vector.

> [!WARNING]
> `wc_get_order()` takes the order ID, not the number the customer sees. On a plain store they match, but with a sequential order numbers plugin the customer's "order 1052" is a different record, so this tool would return the wrong order or none. Resolve the number first, for example with that plugin's `find_order_by_order_number()`, then call `wc_get_order()` on the ID it returns.

One way to wire an order question so that authorisation never depends on anything the model says:

```mermaid
sequenceDiagram
    participant B as Chat widget
    participant WP as WordPress REST endpoint
    participant S as AI service
    participant M as Model
    participant T as Order tool in WordPress
    B->>WP: Message with REST nonce
    WP->>WP: Check nonce and rate limit, read the logged in user ID
    WP->>S: Message plus user ID, server to server key
    S->>M: Prompt with tool definitions
    M-->>S: Call order status with an order number
    S->>T: Order number plus the user ID that WordPress supplied
    T->>T: Load order, compare its customer ID with that user ID
    T-->>S: Compact order projection, or Not authorised
    S->>M: Tool result
    M-->>S: Answer
    S-->>WP: Answer
    WP-->>B: Answer
```

## Product search as a tool

Natural language in, WooCommerce query out. Give the model a tool with real filter parameters rather than letting it search text.

```php
<?php

$args = [
    'status'     => 'publish',
    'limit'      => 10,
    'category'   => $category ? [$category] : [],
    'stock_status' => 'instock',
    'orderby'    => 'relevance',
];

if ($maxPrice !== null) {
    $args['meta_query'][] = ['key' => '_price', 'value' => $maxPrice, 'compare' => '<=', 'type' => 'NUMERIC'];
}

$products = wc_get_products($args);
```

Return a compact projection: name, price, stock status, permalink, and one line of description. Not the whole product object.

## Security specifics

- Keys in `wp-config.php` constants or a secrets manager, never in `wp_options` and never echoed into a settings field.
- REST endpoints protected with nonces for logged in users and a rate limit by IP and session for guests.

> [!IMPORTANT]
> A nonce only shows that the request came from a page your site rendered. WordPress itself says nonces must never be relied on for authentication or authorisation, so the endpoint's `permission_callback` must still check the logged in user. Watch full page caching too: a nonce baked into cached HTML is shared by every visitor and expires after 12 to 24 hours, which breaks the widget for everyone until the cache clears. Fetch the nonce from an uncached endpoint when the widget opens.
- Never expose the AI service directly to the browser. The widget talks to WordPress, WordPress talks to the service with a server to server key.
- Sanitise and escape everything, as always. User chat messages end up in the database and in the admin UI.
- Cap message length and conversation length server side.
- If the site is multilingual with WPML or Polylang, scope retrieval by language or the bot will cite the wrong translation.

## Cost control on a store

- Cache generated product descriptions keyed by a hash of the inputs, in post meta. A product re save should not regenerate and recharge.
- Rate limit per IP, per session, and globally per day with a hard cap.
- Set a monthly spend ceiling in the service and degrade to a "contact us" message rather than failing open.
- Log every call against the site so you can show the client exactly what they spent and on what.

## From the books

- **Professional WordPress Plugin Development** (Brad Williams, Justin Tadlock, John James Jacoby, Wiley, 2nd ed. 2020), Chapter 12 "REST API": registering custom routes, permission callbacks, and authentication, which is the plugin half of the architecture above.
- **Professional WordPress Plugin Development** (Wiley, 2nd ed. 2020), Chapter 4 "Security and Performance": the WordPress way to check capabilities, use nonces, and sanitise and escape data. Chat messages are untrusted input that ends up in the admin UI, so every rule in this chapter applies to the conversation log.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": builds up an AI application in steps (enhance context, add guardrails, add a model gateway, add caches). The external service in this module is that architecture at small scale, and the spend cap and per site logging are the gateway step.

## Exercise

1. Build a plugin that syncs posts, pages, and products to an external index with hooks, including deindex on unpublish and delete.
2. Build the external service with hybrid retrieval over that content.
3. Implement order lookup and product search as tools with proper authorisation.
4. Ship the front end widget, lazy loaded, under 100 KB, with streaming and a human handoff.
5. Add rate limiting, a spend cap, and a per site usage report.
6. Test with a product that gets unpublished, and verify the bot stops citing it.

## You are done when

- You can add a full AI support layer to an existing WooCommerce store without touching the theme.
- Order lookup authorises against the real session, and you have tested the attack.
- You have a per site cost report you can send the client monthly.

## References

**Official docs**

- [WooCommerce REST API Documentation - WP REST API v3](https://woocommerce.github.io/woocommerce-rest-api-docs/) - orders, products, and authentication, for when your service reads store data over HTTP instead of PHP.
- [REST API Handbook](https://developer.wordpress.org/rest-api/) - adding custom endpoints and choosing an authentication method.
- [Nonces](https://developer.wordpress.org/apis/security/nonces/) - what a nonce protects against, its lifetime, and why it is not access control.
- [API Reference](https://actionscheduler.org/api/) - Action Scheduler functions, including the `$unique` flag on `as_enqueue_async_action` and `as_has_scheduled_action`.
- [save_post](https://developer.wordpress.org/reference/hooks/save_post/) - hook reference, including the post type specific `save_post_{$post->post_type}` variant that avoids extra callbacks.
- [Sequential Order Numbers for WooCommerce](https://wordpress.org/plugins/woocommerce-sequential-order-numbers/) - shows how order numbers diverge from order IDs and how to look an order up by its number.

**Specifications**

- [2025 Top 10 Risk and Mitigations for LLMs and Gen AI Apps](https://genai.owasp.org/llm-top-10/) - OWASP's list; prompt injection, sensitive information disclosure, and unbounded consumption all apply to a store bot.
