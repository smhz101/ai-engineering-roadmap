# 02. Running Local and Open Weight Models

Worth knowing, worth offering, and worth being honest with clients about.

## The legitimate reasons

1. **Data cannot leave the premises.** Government, healthcare, legal, defence, or a client policy that simply forbids it. This is the strongest reason and often the only one that survives analysis.
2. **Very high volume** where per token pricing exceeds the amortised cost of hardware.
3. **Offline or air gapped** deployment.
4. **Fine tuning on proprietary data** you cannot send to a third party.
5. **Latency**, when a small model running locally beats a network round trip.
6. **Vendor independence** as a strategic position.

## The honest costs

- **Quality gap.** Open weight models have closed much of the distance on general tasks and still lag on hard reasoning, long context reliability, tool calling, and structured output. Tool calling in particular is often the weak point, and it is exactly what agents need.
- **Operations.** You own GPU provisioning, model serving, scaling, monitoring, and upgrades. That is real engineering time.
- **Capacity planning.** Concurrency on a fixed GPU is a hard constraint, unlike an API that absorbs your bursts.
- **Your time.** For most agency projects, the engineering hours spent on self hosting exceed the token savings by a wide margin. Say this out loud to clients who want local for cost reasons rather than compliance reasons, because usually they are wrong about the economics.

## Practical setup

**For local development and small internal tools:** a desktop runner on a workstation with enough VRAM. Easiest possible start, good enough for prototyping and for low volume internal assistants. Pick a model whose quantised weights fit your VRAM with room for the context.

**For a production server:** a proper inference server with continuous batching, paged attention, and an OpenAI compatible API surface so your existing code works unchanged. This is the deployment shape that actually scales.

**Sizing rule of thumb:** weights in VRAM is roughly parameters times bytes per parameter. A quantised model at 4 bits per parameter needs roughly half a gigabyte per billion parameters, plus memory for the key value cache which scales with context length and concurrency. Underestimating the key value cache is the usual mistake.

**Quantisation:** 8 bit is nearly lossless for most tasks. 4 bit is a reasonable trade for most. Below that, quality degrades noticeably. Test on your own eval set rather than trusting a general claim.

## Where open weight models shine

- **Embeddings.** Open embedding models are competitive and cheap to run. This is often the easiest local win, and it keeps your document content in house even when generation is remote.
- **Reranking.** Same argument.
- **Classification and extraction** on a narrow task, especially fine tuned.
- **Transcription.** Open speech to text models are strong.
- **Moderation and screening.**
- **Privacy sensitive preprocessing.** Redact locally, then send the redacted text to a remote model. A hybrid that satisfies many compliance requirements at a fraction of the cost of going fully local.

That last pattern deserves emphasis: **hybrid is usually the right answer**. Sensitive handling local, heavy reasoning remote, with a documented boundary. It gives the client most of the compliance benefit without the operational burden of running a frontier scale model.

## Keeping your code portable

Most serving stacks expose an OpenAI compatible endpoint, so your provider adapter from section 01 should work with a base URL change. Verify tool calling and structured output specifically, since compatibility there is often partial.

Keep a local model as a configured fallback in your provider chain even if you do not use it, and you have a credible answer when a client asks about vendor dependency.

## Exercise

1. Run an open weight model locally and point an existing project at it by changing the base URL. Note everything that breaks.
2. Run your eval set against it and record the quality, cost, and latency difference against your usual model.
3. Test tool calling and structured output specifically, and document the gaps.
4. Replace your remote embedding model with a local one in a RAG project and measure recall at 5 before and after.
5. Build the hybrid pattern: local redaction, remote generation. Write the data flow diagram you would show a compliance officer.

## You are done when

- You can offer a local or hybrid deployment credibly, with real numbers on the quality gap.
- You can tell a client honestly when local is a compliance requirement and when it is a false economy.
- Your code runs against a local endpoint with a configuration change.
