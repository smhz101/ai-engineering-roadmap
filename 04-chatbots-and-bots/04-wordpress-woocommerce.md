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
flowchart TD
    subgraph wp["WordPress site"]
        WID["Chat widget<br/>lazy loaded, nonce protected"]
        REST["REST endpoints<br/>rate limited"]
        HOOK["Hooks: save_post, delete_post,<br/>woocommerce_update_product"]
        AS[Action Scheduler jobs]
    end
    subgraph svc["Your AI service, outside WordPress"]
        ING[Ingestion and index]
        RET[Retrieval and generation]
        TOOL[Tools: order lookup, product search]
        OBS[(Logging and cost)]
    end
    WID --> REST
    REST -->|server to server key| RET
    HOOK --> AS
    AS -->|index or deindex| ING
    ING --> VDB[(Vector store)]
    RET --> VDB
    RET --> TOOL
    TOOL -->|authorised by session| WOO[WooCommerce data]
    RET --> OBS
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
- Never expose the AI service directly to the browser. The widget talks to WordPress, WordPress talks to the service with a server to server key.
- Sanitise and escape everything, as always. User chat messages end up in the database and in the admin UI.
- Cap message length and conversation length server side.
- If the site is multilingual with WPML or Polylang, scope retrieval by language or the bot will cite the wrong translation.

## Cost control on a store

- Cache generated product descriptions keyed by a hash of the inputs, in post meta. A product re save should not regenerate and recharge.
- Rate limit per IP, per session, and globally per day with a hard cap.
- Set a monthly spend ceiling in the service and degrade to a "contact us" message rather than failing open.
- Log every call against the site so you can show the client exactly what they spent and on what.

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
