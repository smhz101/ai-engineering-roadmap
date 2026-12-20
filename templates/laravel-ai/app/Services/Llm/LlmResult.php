<?php

declare(strict_types=1);

namespace App\Services\Llm;

final readonly class LlmResult
{
    /** @param list<array{id:string,name:string,arguments:array<string,mixed>}> $toolCalls */
    public function __construct(
        public string $text,
        public string $stopReason,
        public int $inputTokens,
        public int $outputTokens,
        public string $model,
        public array $toolCalls = [],
    ) {}

    public function wasTruncated(): bool
    {
        return $this->stopReason === 'max_tokens';
    }

    public function costUsd(float $inputPerMillion, float $outputPerMillion): float
    {
        return ($this->inputTokens / 1_000_000) * $inputPerMillion
             + ($this->outputTokens / 1_000_000) * $outputPerMillion;
    }

    /** @return array<string,mixed> */
    public function decodeJson(): array
    {
        $clean = trim((string) preg_replace('/^```(?:json)?|```$/m', '', $this->text));

        $data = json_decode($clean, true);
        if (is_array($data)) {
            return $data;
        }

        $start = strpos($clean, '{');
        $end   = strrpos($clean, '}');
        if ($start === false || $end === false || $end <= $start) {
            throw new \JsonException('No JSON object found in model output.');
        }

        $data = json_decode(substr($clean, $start, $end - $start + 1), true, flags: JSON_THROW_ON_ERROR);

        if (!is_array($data)) {
            throw new \JsonException('Decoded value is not an object.');
        }

        return $data;
    }
}
