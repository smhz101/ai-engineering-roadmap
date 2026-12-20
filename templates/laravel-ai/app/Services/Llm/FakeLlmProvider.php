<?php

declare(strict_types=1);

namespace App\Services\Llm;

/**
 * Bind this in tests. Never call a real provider from a test suite:
 * it is slow, costs money, and is non deterministic.
 */
final class FakeLlmProvider implements LlmProvider
{
    /** @param list<LlmResult> $queue */
    public function __construct(private array $queue = []) {}

    public function push(LlmResult $result): self
    {
        $this->queue[] = $result;
        return $this;
    }

    public function complete(
        array $messages,
        ?string $system = null,
        int $maxTokens = 1024,
        float $temperature = 0.0,
        ?array $jsonSchema = null,
    ): LlmResult {
        if ($this->queue === []) {
            throw new \RuntimeException('FakeLlmProvider: no queued result.');
        }

        return array_shift($this->queue);
    }

    public function stream(array $messages, ?string $system = null, int $maxTokens = 1024): \Generator
    {
        foreach (str_split($this->complete($messages, $system, $maxTokens)->text, 8) as $chunk) {
            yield $chunk;
        }
    }

    public function embed(array $texts): array
    {
        // Deterministic pseudo embeddings, adequate for wiring tests only.
        return array_map(static function (string $t): array {
            $seed = crc32($t);
            return array_map(
                static fn (int $i): float => sin(($seed % 1000) + $i) ,
                range(0, 1535),
            );
        }, $texts);
    }
}
