<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('llm_calls', function (Blueprint $table) {
            $table->id();
            $table->uuid('trace_id')->index();
            $table->uuid('parent_span_id')->nullable();
            $table->uuid('conversation_id')->nullable()->index();
            $table->foreignId('user_id')->nullable()->index();
            $table->uuid('tenant_id')->nullable()->index();
            $table->string('feature')->index();
            $table->string('prompt_version');
            $table->string('model');
            $table->unsignedInteger('input_tokens');
            $table->unsignedInteger('output_tokens');
            $table->unsignedInteger('cached_input_tokens')->default(0);
            $table->decimal('cost_usd', 12, 6);
            $table->unsignedInteger('latency_ms');
            $table->unsignedInteger('ttft_ms')->nullable();
            $table->string('stop_reason')->nullable();
            $table->unsignedTinyInteger('attempt')->default(1);
            $table->text('error')->nullable();
            $table->json('payload')->nullable();   // prompt, output, tool calls, retrieval
            $table->tinyInteger('feedback')->nullable();
            $table->timestamps();

            $table->index(['feature', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('llm_calls');
    }
};
