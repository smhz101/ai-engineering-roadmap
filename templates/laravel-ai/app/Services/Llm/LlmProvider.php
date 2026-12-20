<?php

declare(strict_types=1);

namespace App\Services\Llm;

interface LlmProvider
{
    /**
     * @param list<array{role:string,content:string}> $messages
     * @param array<string,mixed>|null $jsonSchema
     */
    public function complete(
        array $messages,
        ?string $system = null,
        int $maxTokens = 1024,
        float $temperature = 0.0,
        ?array $jsonSchema = null,
    ): LlmResult;

    /**
     * @param list<array{role:string,content:string}> $messages
     * @return \Generator<int,string>
     */
    public function stream(array $messages, ?string $system = null, int $maxTokens = 1024): \Generator;

    /**
     * @param list<string> $texts
     * @return list<list<float>>
     */
    public function embed(array $texts): array;
}
