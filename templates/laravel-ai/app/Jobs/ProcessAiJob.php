<?php

declare(strict_types=1);

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;

/**
 * Shape for any queued AI job. Note: tries, backoff, timeout, a failed()
 * handler, and a needs_review terminal state rather than a silent drop.
 */
class ProcessAiJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 3;
    public int $timeout = 180;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(public string $jobId) {}

    public function handle(\App\Services\Llm\LlmProvider $llm): void
    {
        $job = DB::table('ai_jobs')->where('id', $this->jobId)->first();

        if ($job === null || $job->status === 'completed') {
            return; // idempotent: already done, or gone
        }

        DB::table('ai_jobs')->where('id', $this->jobId)->update([
            'status'     => 'running',
            'started_at' => now(),
            'attempts'   => DB::raw('attempts + 1'),
        ]);

        // ... do the work, validate the output ...
        // On validation failure after retries, do NOT throw it away:
        //   status = 'needs_review', and notify a human.
    }

    public function failed(\Throwable $e): void
    {
        DB::table('ai_jobs')->where('id', $this->jobId)->update([
            'status' => 'failed',
            'error'  => substr($e->getMessage(), 0, 2000),
        ]);
    }
}
