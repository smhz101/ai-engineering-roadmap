# 04. PHP and Laravel Integration

Most of your existing client base runs on PHP. Being the person who can add AI to a Laravel or WordPress codebase without rewriting it is a commercially useful position.

## Architecture decision first

You have three options for adding AI to a PHP application:

**1. Everything in PHP.** Simplest to deploy and reason about. Fine for synchronous, short calls: extraction, classification, single turn generation. Weak for streaming under load and for agent frameworks, since the ecosystem is thinner.

**2. PHP plus a Node sidecar.** Laravel owns the domain, auth, and data. A small Node service owns streaming, agents, and vector search. They talk over HTTP or a queue. This is the pragmatic answer for most agencies and is what I would default to for anything agentic.

**3. PHP plus a managed platform.** Offload retrieval and agent orchestration to a hosted service and call it from Laravel. Fastest to ship, least control, per seat or per call costs.

Choose deliberately and write the decision down. Clients ask.

## Laravel service layer

```php
<?php

declare(strict_types=1);

namespace App\Services\Llm;

interface LlmProvider
{
    /** @param list<array{role:string,content:string}> $messages */
    public function complete(
        array $messages,
        ?string $system = null,
        int $maxTokens = 1024,
        float $temperature = 0.0,
        ?array $jsonSchema = null,
    ): LlmResult;

    /** @return \Generator<int,string> */
    public function stream(array $messages, ?string $system = null, int $maxTokens = 1024): \Generator;

    /** @param list<string> $texts @return list<list<float>> */
    public function embed(array $texts): array;
}
```

```php
<?php

declare(strict_types=1);

namespace App\Services\Llm;

final readonly class LlmResult
{
    public function __construct(
        public string $text,
        public string $stopReason,
        public int $inputTokens,
        public int $outputTokens,
        public string $model,
        public array $toolCalls = [],
    ) {}

    public function costUsd(float $inputPerM, float $outputPerM): float
    {
        return ($this->inputTokens / 1_000_000) * $inputPerM
             + ($this->outputTokens / 1_000_000) * $outputPerM;
    }
}
```

```php
<?php

declare(strict_types=1);

namespace App\Services\Llm;

use Illuminate\Support\Facades\Http;
use Illuminate\Http\Client\RequestException;

final class HttpLlmProvider implements LlmProvider
{
    public function __construct(
        private string $baseUrl,
        private string $apiKey,
        private string $model,
    ) {}

    public function complete(
        array $messages,
        ?string $system = null,
        int $maxTokens = 1024,
        float $temperature = 0.0,
        ?array $jsonSchema = null,
    ): LlmResult {
        $payload = array_filter([
            'model'       => $this->model,
            'system'      => $system,
            'messages'    => $messages,
            'max_tokens'  => $maxTokens,
            'temperature' => $temperature,
            'response_format' => $jsonSchema
                ? ['type' => 'json_schema', 'json_schema' => $jsonSchema]
                : null,
        ], static fn ($v) => $v !== null);

        $response = Http::withToken($this->apiKey)
            ->timeout(120)
            ->connectTimeout(10)
            ->retry(3, 500, function (\Throwable $e) {
                return $e instanceof RequestException
                    && in_array($e->response->status(), [408, 429, 500, 502, 503, 504, 529], true);
            }, throw: true)
            ->post("{$this->baseUrl}/messages", $payload)
            ->throw()
            ->json();

        return new LlmResult(
            text:         $this->extractText($response),
            stopReason:   $response['stop_reason'] ?? 'end_turn',
            inputTokens:  $response['usage']['input_tokens'] ?? 0,
            outputTokens: $response['usage']['output_tokens'] ?? 0,
            model:        $response['model'] ?? $this->model,
        );
    }

    public function stream(array $messages, ?string $system = null, int $maxTokens = 1024): \Generator
    {
        $response = Http::withToken($this->apiKey)
            ->withOptions(['stream' => true])
            ->timeout(300)
            ->post("{$this->baseUrl}/messages", array_filter([
                'model'      => $this->model,
                'system'     => $system,
                'messages'   => $messages,
                'max_tokens' => $maxTokens,
                'stream'     => true,
            ], static fn ($v) => $v !== null));

        $body = $response->toPsrResponse()->getBody();
        $buffer = '';

        while (!$body->eof()) {
            $buffer .= $body->read(1024);

            while (($pos = strpos($buffer, "\n\n")) !== false) {
                $frame  = substr($buffer, 0, $pos);
                $buffer = substr($buffer, $pos + 2);

                foreach (explode("\n", $frame) as $line) {
                    if (!str_starts_with($line, 'data: ')) {
                        continue;
                    }
                    $data = json_decode(substr($line, 6), true);
                    if (is_array($data) && isset($data['delta']['text'])) {
                        yield $data['delta']['text'];
                    }
                }
            }
        }
    }

    public function embed(array $texts): array
    {
        $response = Http::withToken($this->apiKey)
            ->timeout(60)
            ->post("{$this->baseUrl}/embeddings", [
                'model' => config('llm.embedding_model'),
                'input' => $texts,
            ])
            ->throw()
            ->json();

        return array_map(static fn (array $d) => $d['embedding'], $response['data']);
    }

    private function extractText(array $response): string
    {
        if (isset($response['content']) && is_array($response['content'])) {
            return implode('', array_map(
                static fn (array $block) => $block['text'] ?? '',
                array_filter($response['content'], static fn ($b) => ($b['type'] ?? '') === 'text'),
            ));
        }

        return $response['choices'][0]['message']['content'] ?? '';
    }
}
```

Bind it in a service provider:

```php
<?php

namespace App\Providers;

use App\Services\Llm\{LlmProvider, HttpLlmProvider};
use Illuminate\Support\ServiceProvider;

class LlmServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(LlmProvider::class, fn () => new HttpLlmProvider(
            baseUrl: config('llm.base_url'),
            apiKey:  config('llm.api_key'),
            model:   config('llm.model'),
        ));
    }
}
```

## Queue everything that is not instant

```php
<?php

namespace App\Jobs;

use App\Services\Llm\LlmProvider;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class TriageTicketJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 180;
    public array $backoff = [10, 60, 300];

    public function __construct(public int $ticketId) {}

    public function handle(LlmProvider $llm, \App\Services\TriageService $triage): void
    {
        $ticket = \App\Models\Ticket::findOrFail($this->ticketId);
        $result = $triage->run($ticket->body);

        $ticket->update([
            'category'  => $result['category'],
            'urgency'   => $result['urgency'],
            'ai_summary'=> $result['summary'],
            'triaged_at'=> now(),
        ]);
    }

    public function failed(\Throwable $e): void
    {
        \App\Models\Ticket::where('id', $this->ticketId)
            ->update(['triage_status' => 'failed']);
    }
}
```

Never put a model call in a synchronous web request unless the user is watching it stream. HTTP timeouts and PHP FPM worker exhaustion will find you otherwise.

## Usage logging

```php
Schema::create('llm_calls', function (Blueprint $table) {
    $table->id();
    $table->uuid('request_id')->index();
    $table->foreignId('user_id')->nullable()->index();
    $table->string('feature')->index();
    $table->string('prompt_version');
    $table->string('model');
    $table->unsignedInteger('input_tokens');
    $table->unsignedInteger('output_tokens');
    $table->decimal('cost_usd', 10, 6);
    $table->unsignedInteger('latency_ms');
    $table->string('stop_reason');
    $table->unsignedTinyInteger('attempt')->default(1);
    $table->text('error')->nullable();
    $table->timestamps();
});
```

Then a simple monthly report query becomes your margin dashboard, and your evidence when a client asks what they are paying for.

## WordPress specifics

For WordPress and WooCommerce, the pattern that works:

- Put the model call in a WP Cron job or Action Scheduler task, never in a page load.
- Store API keys in `wp-config.php` constants, not in an options row, and never expose them in a settings page that shows the value.
- Use the REST API with a nonce for the front end chat widget, and apply a rate limit per IP and per user.
- Cache generated content in post meta with a hash of the input, so a re save does not regenerate and recharge.
- If you are shipping this as a plugin for others, put the key handling behind a filter so agencies can use their own secrets manager.

Covered further in `04-chatbots-and-bots/04-wordpress-woocommerce.md`.

## Exercise

1. Build the Laravel service layer above with one provider and a fake provider for tests.
2. Add the `llm_calls` table and log every call. Write an Artisan command that prints month to date spend by feature.
3. Move a synchronous call to a queued job with backoff and a `failed` handler.
4. Build one extraction feature end to end: upload a document, queue, extract, store validated JSON, display.

## You are done when

- Your Laravel apps have a provider interface, a fake for tests, queued jobs, and per call cost logging.
- You can add an AI feature to an existing client Laravel project without touching their domain code.
- You have a written position on PHP only versus a Node sidecar, and you can defend it on a call.
