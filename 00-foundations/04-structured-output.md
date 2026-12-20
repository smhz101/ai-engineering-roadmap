# 04. Structured Output and Schema Enforcement

The moment an LLM becomes part of a real system, you need its output to be data, not prose. This module is about making that reliable.

## Why this matters more than it sounds

Your parser is now part of your failure surface. A chatbot that occasionally writes "Sure! Here's the JSON:" before the JSON will take down a production endpoint. In a client project, this is the difference between a demo and a product.

## The four levels of reliability

**Level 1: ask nicely.** Put the schema in the prompt and hope. Works most of the time. Fails in production.

**Level 2: ask nicely plus defensive parsing.** Strip markdown fences, find the first `{` and last `}`, parse, validate, retry on failure. This is the minimum acceptable approach and you should implement it even when using level 3 or 4, as a fallback.

**Level 3: JSON mode.** Most providers offer a flag that guarantees syntactically valid JSON. It does not guarantee your schema. You still validate.

**Level 4: constrained decoding / structured outputs.** The provider accepts a JSON Schema and constrains generation so the output conforms. This is the right default when available. Caveats: schemas may need every field required with nullable unions rather than optional fields, deeply nested or recursive schemas may be rejected, and there is sometimes a first call latency cost while the schema is compiled.

**Tool calling as structured output.** A clean trick: define a single tool whose parameters are your schema and force the model to call it. The arguments come back as validated structured data. This works across providers and is often the most portable option.

## Schema design rules

- **Flat beats nested.** Three levels deep is usually too many.
- **Enums over free strings.** `"urgency": "urgent" | "normal" | "low"` is testable. `"urgency": string` is not.
- **Make nullability explicit.** Always state in the prompt what to do when a value is unknown. Without that instruction, the model invents a plausible value.
- **Add a confidence or reasoning field** when you need to route low confidence cases to a human.
- **Describe every field.** Schema descriptions are read by the model and they work.
- **Avoid booleans for three state things.** `is_urgent: boolean` cannot express "unclear".

Good:

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["invoice_number", "total", "currency", "line_items", "confidence"],
  "properties": {
    "invoice_number": { "type": ["string", "null"], "description": "As printed on the document. Null if absent." },
    "total":    { "type": ["number", "null"], "description": "Grand total including tax." },
    "currency": { "type": ["string", "null"], "description": "ISO 4217 code, e.g. USD, PKR." },
    "line_items": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["description", "quantity", "unit_price"],
        "properties": {
          "description": { "type": "string" },
          "quantity":    { "type": "number" },
          "unit_price":  { "type": "number" }
        }
      }
    },
    "confidence": { "type": "string", "enum": ["high", "medium", "low"] }
  }
}
```

## Validate, then handle failure

Schema conformance is not correctness. A well formed object can still contain a hallucinated invoice number. Two layers:

```ts
import { z } from "zod";

const Invoice = z.object({
  invoice_number: z.string().nullable(),
  total: z.number().nullable(),
  currency: z.string().length(3).nullable(),
  line_items: z.array(z.object({
    description: z.string(),
    quantity: z.number().positive(),
    unit_price: z.number().nonnegative(),
  })),
  confidence: z.enum(["high", "medium", "low"]),
});

type Invoice = z.infer<typeof Invoice>;

// Layer 2: business rules the schema cannot express
function checkBusinessRules(inv: Invoice): string[] {
  const problems: string[] = [];
  const sum = inv.line_items.reduce((a, li) => a + li.quantity * li.unit_price, 0);
  if (inv.total !== null && Math.abs(sum - inv.total) > 0.05 * inv.total) {
    problems.push("Line items do not sum to the stated total");
  }
  if (inv.confidence === "low") problems.push("Model reported low confidence");
  return problems;
}
```

A retry loop that feeds the validation error back is cheap and effective:

```ts
async function extractWithRetry(text: string, maxAttempts = 3): Promise<Invoice> {
  let lastError = "";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const raw = await callModel(buildPrompt(text, lastError));
    const parsed = Invoice.safeParse(tryParseJson(raw));
    if (parsed.success) return parsed.data;
    lastError = JSON.stringify(parsed.error.issues);
  }
  throw new Error(`Extraction failed after ${maxAttempts} attempts: ${lastError}`);
}

function tryParseJson(raw: string): unknown {
  const cleaned = raw.trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try { return JSON.parse(cleaned); } catch { /* fall through */ }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return JSON.parse(cleaned.slice(start, end + 1));
  }
  throw new Error("No JSON object found in model output");
}
```

In PHP, the same shape with a validation library or hand rolled checks:

```php
<?php

final class InvoiceExtractor
{
    public function __construct(private LlmClient $llm) {}

    /** @return array<string,mixed> */
    public function extract(string $text, int $maxAttempts = 3): array
    {
        $lastError = '';

        for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
            $raw    = $this->llm->complete($this->buildPrompt($text, $lastError));
            $parsed = $this->decode($raw);

            if ($parsed === null) {
                $lastError = 'Output was not valid JSON.';
                continue;
            }

            $errors = $this->validate($parsed);
            if ($errors === []) {
                return $parsed;
            }

            $lastError = implode('; ', $errors);
        }

        throw new RuntimeException("Extraction failed: {$lastError}");
    }

    private function decode(string $raw): ?array
    {
        $clean = trim(preg_replace('/^```(?:json)?|```$/m', '', $raw) ?? '');
        $data  = json_decode($clean, true);

        if (is_array($data)) {
            return $data;
        }

        $start = strpos($clean, '{');
        $end   = strrpos($clean, '}');
        if ($start === false || $end === false || $end <= $start) {
            return null;
        }

        $data = json_decode(substr($clean, $start, $end - $start + 1), true);
        return is_array($data) ? $data : null;
    }

    /** @return list<string> */
    private function validate(array $d): array
    {
        $errors = [];
        foreach (['invoice_number', 'total', 'currency', 'line_items', 'confidence'] as $key) {
            if (!array_key_exists($key, $d)) {
                $errors[] = "Missing field: {$key}";
            }
        }
        if (isset($d['confidence']) && !in_array($d['confidence'], ['high', 'medium', 'low'], true)) {
            $errors[] = 'confidence must be high, medium or low';
        }
        return $errors;
    }

    private function buildPrompt(string $text, string $lastError): string
    {
        $correction = $lastError === ''
            ? ''
            : "\n\nYour previous output was rejected: {$lastError}\nReturn corrected JSON only.";

        return file_get_contents(__DIR__ . '/prompts/invoice/v1.md')
            . $correction
            . "\n\n<document>\n{$text}\n</document>";
    }
}
```

## Streaming structured output

Streaming and strict JSON fight each other, because partial JSON is invalid JSON. Options:

- Do not stream structured calls. Show a spinner. Usually fine, since extraction calls are short.
- Stream a prose answer and make a second non streamed call for the structured metadata.
- Use a partial JSON parser that tolerates incomplete objects, and render progressively. Adds complexity, worth it only for long generations the user watches.

## Exercise

1. Build an invoice extractor over 10 real PDF or image invoices. Measure field level accuracy, not just "did it parse".
2. Implement the retry with error feedback loop. Log how often attempt 2 succeeds. That number tells you how good your prompt is.
3. Implement the same extraction using the tool calling trick and compare reliability against JSON mode.
4. Write the business rule layer for your domain and find one case where schema valid output was factually wrong.

## You are done when

- Every model call in your code returns through a validator, with no raw `JSON.parse` on model output anywhere.
- You have a retry strategy and you log its hit rate.
- You can explain the difference between schema valid and correct, with an example from your own project.

## Further reading

- Your provider's structured outputs or JSON mode documentation.
- JSON Schema specification, the validation keywords section.
- Zod (TypeScript) or a PHP validation library of your choice.
