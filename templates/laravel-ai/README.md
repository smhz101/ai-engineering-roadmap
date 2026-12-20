# laravel-ai template

The service layer shape for adding AI to a Laravel application without entangling it with your domain code.

- `app/Services/Llm/LlmProvider.php` - the interface your services depend on.
- `app/Services/Llm/LlmResult.php` - the result object, with cost calculation, truncation check, and defensive JSON decoding.
- `app/Services/Llm/FakeLlmProvider.php` - bind this in tests. Never call a real provider from a test suite.
- `database/migrations/..._create_llm_calls_table.php` - usage and cost logging. Add this on day one of every project.
- `app/Jobs/ProcessAiJob.php` - the queued job shape, including the `needs_review` terminal state.

## Wiring

```php
// app/Providers/LlmServiceProvider.php
$this->app->singleton(LlmProvider::class, fn () => new HttpLlmProvider(
    baseUrl: config('llm.base_url'),
    apiKey:  config('llm.api_key'),
    model:   config('llm.model'),
));
```

```php
// In a test
$this->app->instance(LlmProvider::class, (new FakeLlmProvider())->push(
    new LlmResult(text: '{"category":"billing"}', stopReason: 'end_turn',
                  inputTokens: 120, outputTokens: 8, model: 'fake')
));
```

## Rules

- No controller or domain class calls a provider SDK. They depend on `LlmProvider`.
- Every call writes a row to `llm_calls`.
- No model call in a synchronous request unless it is streaming to a watching user.
- A failed extraction becomes `needs_review`, never a silent drop.
