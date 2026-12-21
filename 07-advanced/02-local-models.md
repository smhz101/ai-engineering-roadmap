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

Both setups share the same stack, and only the runtime layer changes:

```mermaid
flowchart TD
    App["Your app and provider adapter"] -->|"base URL change only"| API["OpenAI compatible API"]
    API --> Runtime{"Runtime"}
    Runtime -->|"development, small internal tools"| Desktop["Desktop runner on a workstation"]
    Runtime -->|"production"| Server["Inference server: continuous batching, paged attention"]
    Desktop --> Mem["GPU VRAM: quantised weights plus key value cache"]
    Server --> Mem
```

> [!NOTE]
> Concrete names for these layers: Ollama, which runs GGUF quantised model files from the llama.cpp ecosystem, is the common desktop runner and serves an OpenAI compatible API at `http://localhost:11434/v1/`. vLLM is the common production server; `vllm serve <model>` starts an OpenAI compatible endpoint with continuous batching and PagedAttention.

> [!WARNING]
> Ollama's API has no authentication of its own. If you make it listen on anything other than localhost, put it behind a private network or a reverse proxy that checks a key. vLLM takes an `--api-key` flag; set it on any server another machine can reach.

**Sizing rule of thumb:** weights in VRAM is roughly parameters times bytes per parameter. A quantised model at 4 bits per parameter needs roughly half a gigabyte per billion parameters, plus memory for the key value cache which scales with context length and concurrency. Underestimating the key value cache is the usual mistake.

> [!TIP]
> Work the key value cache out before buying hardware: per token it is 2 x layers x key value heads x head dimension x bytes per value. For Llama 3.1 8B (32 layers, 8 key value heads, head dimension 128) at 16 bit that is about 128 KB per token, so one 8,000 token conversation needs about 1 GB and 16 concurrent ones need about 16 GB, four times the 4 GB of 4 bit weights.

**Quantisation:** 8 bit is nearly lossless for most tasks. 4 bit is a reasonable trade for most. Below that, quality degrades noticeably. Test on your own eval set rather than trusting a general claim.

## Where open weight models shine

- **Embeddings.** Open embedding models are competitive and cheap to run. This is often the easiest local win, and it keeps your document content in house even when generation is remote.
- **Reranking.** Same argument.
- **Classification and extraction** on a narrow task, especially fine tuned.
- **Transcription.** Open speech to text models are strong.
- **Moderation and screening.**
- **Privacy sensitive preprocessing.** Redact locally, then send the redacted text to a remote model. A hybrid that satisfies many compliance requirements at a fraction of the cost of going fully local.

That last pattern deserves emphasis: **hybrid is usually the right answer**. Sensitive handling local, heavy reasoning remote, with a documented boundary. It gives the client most of the compliance benefit without the operational burden of running a frontier scale model.

The hybrid pattern, with the boundary you document for the compliance officer:

```mermaid
flowchart LR
    subgraph Premises["Client premises"]
        Input["Sensitive input"] --> Redact["Local model: redact"]
        Docs["Documents"] --> Embed["Local embedding model"]
        Embed --> Index["Vector index stays in house"]
    end
    subgraph Remote["Remote provider"]
        Reason["Remote model: heavy reasoning"]
    end
    Redact -->|"redacted text only, documented boundary"| Reason
    Reason -->|"answer"| App["Your app"]
```

## Keeping your code portable

Most serving stacks expose an OpenAI compatible endpoint, so your provider adapter from section 01 should work with a base URL change. Verify tool calling and structured output specifically, since compatibility there is often partial.

Keep a local model as a configured fallback in your provider chain even if you do not use it, and you have a credible answer when a client asks about vendor dependency.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 9 "Inference Optimization": explains what makes inference slow and expensive and the main fixes, including quantization, batching, and key value cache management. It gives you the vocabulary to judge a serving stack rather than trust its benchmark page.
- **LLM Engineer's Handbook** (Paul Iusztin and Maxime Labonne, Packt, 2024), Chapter 8 "Inference Optimization": covers speculative decoding, model parallelism, and weight quantization, and compares inference engines. Useful when you move from the desktop runner to a production server.
- **Build a Large Language Model (From Scratch)** (Sebastian Raschka, Manning, 2024), Chapter 7 "Fine-tuning to follow instructions": the chapter ends by scoring the fine tuned model's answers with a larger model run locally through Ollama, a small, honest example of a local model doing useful evaluation work.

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

## References

**Official docs**

- [OpenAI compatibility (Ollama)](https://docs.ollama.com/api/openai-compatibility) - which OpenAI endpoints and fields Ollama supports, so you know what your adapter can rely on.
- [OpenAI-Compatible Server (vLLM)](https://docs.vllm.ai/en/stable/serving/online_serving/openai_compatible_server/) - running vLLM as a drop in endpoint for production.
- [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) - the engine under most desktop runners, with quantisation from 1.5 to 8 bits and its own OpenAI compatible server.
- [Choose a method (Hugging Face Transformers quantization)](https://huggingface.co/docs/transformers/main/en/quantization/selecting) - how to pick a quantisation method, with accuracy and size comparisons at 8, 4, and fewer bits.

**Papers**

- [Kwon et al., 2023, "Efficient Memory Management for Large Language Model Serving with PagedAttention"](https://arxiv.org/abs/2309.06180) - the vLLM paper, and the clearest explanation of why the key value cache dominates serving memory.
