# Reading List

Prefer primary sources. Model behaviour, pricing, and capabilities change fast, so a blog post from last year may be actively misleading.

## Read first, and keep returning to

- **Your provider's own documentation.** The concepts guides, not just the API reference. The official prompt engineering, tool calling, structured output, and prompt caching pages are the best material available and they are kept current.
- **Your provider's pricing page.** Check it monthly. Every cost number you quote should come from here, today.
- **Your provider's rate limit documentation.** Know your ceilings before you hit them.

## Books, chapter by chapter

Each module's "From the books" section points to the chapters below. Read the chapter after you finish the module, not before. Chapter numbers and titles were checked against the publishers' tables of contents.

### Core AI engineering

**AI Engineering** (Chip Huyen, O'Reilly, 2025. The closest thing to a textbook for this whole roadmap. If you buy one book, buy this one.)

- Chapter 2 "Understanding Foundation Models": [01-how-llms-work](../00-foundations/01-how-llms-work.md), [04-structured-output](../00-foundations/04-structured-output.md), [01-chat-api-basics](../01-apis-and-sdks/01-chat-api-basics.md)
- Chapter 3 "Evaluation Methodology": [03-embeddings](../02-rag/03-embeddings.md), [07-rag-evaluation](../02-rag/07-rag-evaluation.md), [01-evals](../06-production/01-evals.md)
- Chapter 4 "Evaluate AI Systems": [05-choosing-a-model](../00-foundations/05-choosing-a-model.md), [06-grounding-and-citations](../02-rag/06-grounding-and-citations.md), [07-rag-evaluation](../02-rag/07-rag-evaluation.md), [02-agent-workflows](../05-automation-n8n/02-agent-workflows.md), [01-evals](../06-production/01-evals.md)
- Chapter 5 "Prompt Engineering": [02-tokens-context-cost](../00-foundations/02-tokens-context-cost.md), [03-prompt-engineering](../00-foundations/03-prompt-engineering.md), [03-guardrails-and-security](../06-production/03-guardrails-and-security.md)
- Chapter 6 "RAG and Agents": [01-what-is-rag](../02-rag/01-what-is-rag.md), [02-chunking](../02-rag/02-chunking.md), [04-vector-databases](../02-rag/04-vector-databases.md), [05-retrieval-and-reranking](../02-rag/05-retrieval-and-reranking.md), [01-agent-fundamentals](../03-agents/01-agent-fundamentals.md), [02-tool-calling](../03-agents/02-tool-calling.md), [03-agent-loop](../03-agents/03-agent-loop.md), [04-memory](../03-agents/04-memory.md), [08-browser-and-computer-use](../03-agents/08-browser-and-computer-use.md), [01-n8n-ai-nodes](../05-automation-n8n/01-n8n-ai-nodes.md)
- Chapter 7 "Finetuning": [01-fine-tuning](../07-advanced/01-fine-tuning.md)
- Chapter 8 "Dataset Engineering": [01-fine-tuning](../07-advanced/01-fine-tuning.md)
- Chapter 9 "Inference Optimization": [02-streaming](../01-apis-and-sdks/02-streaming.md), [03-voice-agents](../04-chatbots-and-bots/03-voice-agents.md), [04-cost-and-latency](../06-production/04-cost-and-latency.md), [02-local-models](../07-advanced/02-local-models.md)
- Chapter 10 "AI Engineering Architecture and User Feedback": [02-streaming](../01-apis-and-sdks/02-streaming.md), [03-node-typescript](../01-apis-and-sdks/03-node-typescript.md), [04-php-laravel](../01-apis-and-sdks/04-php-laravel.md), [06-frameworks](../03-agents/06-frameworks.md), [01-chat-ux](../04-chatbots-and-bots/01-chat-ux.md), [04-wordpress-woocommerce](../04-chatbots-and-bots/04-wordpress-woocommerce.md), [02-agent-workflows](../05-automation-n8n/02-agent-workflows.md), [02-observability](../06-production/02-observability.md), [03-guardrails-and-security](../06-production/03-guardrails-and-security.md), [04-cost-and-latency](../06-production/04-cost-and-latency.md), [05-deployment](../06-production/05-deployment.md), [03-multimodal](../07-advanced/03-multimodal.md)

**Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024. Visual explanations of tokens, embeddings, and retrieval.)

- Chapter 2 "Tokens and Embeddings": [02-tokens-context-cost](../00-foundations/02-tokens-context-cost.md), [03-embeddings](../02-rag/03-embeddings.md)
- Chapter 3 "Looking Inside Large Language Models": [01-how-llms-work](../00-foundations/01-how-llms-work.md)
- Chapter 6 "Prompt Engineering": [03-prompt-engineering](../00-foundations/03-prompt-engineering.md), [04-structured-output](../00-foundations/04-structured-output.md), [05-choosing-a-model](../00-foundations/05-choosing-a-model.md)
- Chapter 7 "Advanced Text Generation Techniques and Tools": [03-agent-loop](../03-agents/03-agent-loop.md), [04-memory](../03-agents/04-memory.md), [06-frameworks](../03-agents/06-frameworks.md)
- Chapter 8 "Semantic Search and Retrieval-Augmented Generation": [01-what-is-rag](../02-rag/01-what-is-rag.md), [05-retrieval-and-reranking](../02-rag/05-retrieval-and-reranking.md), [06-grounding-and-citations](../02-rag/06-grounding-and-citations.md), [07-rag-evaluation](../02-rag/07-rag-evaluation.md)
- Chapter 9 "Multimodal Large Language Models": [03-multimodal](../07-advanced/03-multimodal.md)
- Chapter 10 "Creating Text Embedding Models": [03-embeddings](../02-rag/03-embeddings.md), [01-fine-tuning](../07-advanced/01-fine-tuning.md)

**Prompt Engineering for LLMs** (John Berryman and Albert Ziegler, O'Reilly, 2024. How to assemble prompts and workflows as an engineer, not as a prompt collector.)

- Chapter 2 "Understanding LLMs": [01-how-llms-work](../00-foundations/01-how-llms-work.md), [02-tokens-context-cost](../00-foundations/02-tokens-context-cost.md)
- Chapter 3 "Moving to Chat": [01-chat-api-basics](../01-apis-and-sdks/01-chat-api-basics.md)
- Chapter 4 "Designing LLM Applications": [03-node-typescript](../01-apis-and-sdks/03-node-typescript.md)
- Chapter 5 "Prompt Content": [03-prompt-engineering](../00-foundations/03-prompt-engineering.md)
- Chapter 6 "Assembling the Prompt": [03-prompt-engineering](../00-foundations/03-prompt-engineering.md)
- Chapter 7 "Taming the Model": [04-structured-output](../00-foundations/04-structured-output.md), [05-choosing-a-model](../00-foundations/05-choosing-a-model.md)
- Chapter 8 "Conversational Agency": [01-chat-api-basics](../01-apis-and-sdks/01-chat-api-basics.md), [02-streaming](../01-apis-and-sdks/02-streaming.md), [02-tool-calling](../03-agents/02-tool-calling.md), [01-chat-ux](../04-chatbots-and-bots/01-chat-ux.md)
- Chapter 9 "LLM Workflows": [01-agent-fundamentals](../03-agents/01-agent-fundamentals.md), [05-multi-agent](../03-agents/05-multi-agent.md), [01-n8n-ai-nodes](../05-automation-n8n/01-n8n-ai-nodes.md)
- Chapter 10 "Evaluating LLM Applications": [03-node-typescript](../01-apis-and-sdks/03-node-typescript.md)

**Building Applications with AI Agents** (Michael Albada, O'Reilly, 2025. Tool use, orchestration, memory, and multi agent design.)

- Chapter 1 "Introduction to Agents": [01-agent-fundamentals](../03-agents/01-agent-fundamentals.md)
- Chapter 4 "Tool Use": [02-tool-calling](../03-agents/02-tool-calling.md), [07-mcp](../03-agents/07-mcp.md)
- Chapter 5 "Orchestration": [03-agent-loop](../03-agents/03-agent-loop.md)
- Chapter 6 "Knowledge and Memory": [04-memory](../03-agents/04-memory.md)
- Chapter 8 "From One Agent to Many": [05-multi-agent](../03-agents/05-multi-agent.md)
- Chapter 12 "Protecting Agentic Systems": [07-mcp](../03-agents/07-mcp.md), [08-browser-and-computer-use](../03-agents/08-browser-and-computer-use.md)

**LLM Engineer's Handbook** (Paul Iusztin and Maxime Labonne, Packt, 2024. End to end pipelines: RAG feature and inference pipelines, fine tuning, evaluation.)

- Chapter 4 "RAG Feature Pipeline": [01-what-is-rag](../02-rag/01-what-is-rag.md), [02-chunking](../02-rag/02-chunking.md), [04-vector-databases](../02-rag/04-vector-databases.md)
- Chapter 5 "Supervised Fine-Tuning": [01-fine-tuning](../07-advanced/01-fine-tuning.md)
- Chapter 7 "Evaluating LLMs": [07-rag-evaluation](../02-rag/07-rag-evaluation.md)
- Chapter 8 "Inference Optimization": [02-local-models](../07-advanced/02-local-models.md)
- Chapter 9 "RAG Inference Pipeline": [05-retrieval-and-reranking](../02-rag/05-retrieval-and-reranking.md)

**Build a Large Language Model (From Scratch)** (Sebastian Raschka, Manning, 2024. Optional. Build a small GPT yourself to remove the mystery.)

- Chapter 2 "Working with Text Data": [02-tokens-context-cost](../00-foundations/02-tokens-context-cost.md)
- Chapter 4 "Implementing a GPT Model from Scratch": [01-how-llms-work](../00-foundations/01-how-llms-work.md)
- Chapter 7 "Fine-tuning to follow instructions": [02-local-models](../07-advanced/02-local-models.md)

### Systems and reliability

**Designing Machine Learning Systems** (Chip Huyen, O'Reilly, 2022. Evaluation, deployment, and monitoring for ML systems in general.)

- Chapter 6 "Model Development and Offline Evaluation": [01-evals](../06-production/01-evals.md)
- Chapter 7 "Model Deployment and Prediction Service": [04-cost-and-latency](../06-production/04-cost-and-latency.md)
- Chapter 8 "Data Distribution Shifts and Monitoring": [02-observability](../06-production/02-observability.md)
- Chapter 9 "Continual Learning and Test in Production": [05-deployment](../06-production/05-deployment.md)

**Designing Data-Intensive Applications** (Martin Kleppmann, O'Reilly, 2017. Queues, streams, and distributed failure, which is what most AI backends really are.)

- Chapter 8 "The Trouble with Distributed Systems": [05-reliability](../01-apis-and-sdks/05-reliability.md)
- Chapter 11 "Stream Processing": [04-php-laravel](../01-apis-and-sdks/04-php-laravel.md), [02-messaging-channels](../04-chatbots-and-bots/02-messaging-channels.md), [03-webhooks-and-queues](../05-automation-n8n/03-webhooks-and-queues.md)

**Release It!** (Michael T. Nygard, Pragmatic Bookshelf, 2nd edition, 2018. Timeouts, circuit breakers, and bulkheads.)

- Chapter 4 "Stability Antipatterns": [04-php-laravel](../01-apis-and-sdks/04-php-laravel.md), [03-webhooks-and-queues](../05-automation-n8n/03-webhooks-and-queues.md)
- Chapter 5 "Stability Patterns": [05-reliability](../01-apis-and-sdks/05-reliability.md), [02-messaging-channels](../04-chatbots-and-bots/02-messaging-channels.md), [03-webhooks-and-queues](../05-automation-n8n/03-webhooks-and-queues.md), [05-deployment](../06-production/05-deployment.md)

**Site Reliability Engineering** (Betsy Beyer, Chris Jones, Jennifer Petoff and Niall Richard Murphy (eds.), O'Reilly, 2016. Free to read at sre.google.)

- Chapter 4 "Service Level Objectives": [02-observability](../06-production/02-observability.md)
- Chapter 6 "Monitoring Distributed Systems": [02-observability](../06-production/02-observability.md)
- Chapter 21 "Handling Overload": [05-reliability](../01-apis-and-sdks/05-reliability.md)
- Chapter 22 "Addressing Cascading Failures": [05-reliability](../01-apis-and-sdks/05-reliability.md)

### Chatbots, voice, and WordPress

**Conversational Design** (Erika Hall, A Book Apart, 2018.)

- Whole book: [01-chat-ux](../04-chatbots-and-bots/01-chat-ux.md)

**Designing Voice User Interfaces** (Cathy Pearl, O'Reilly, 2016.)

- Chapter 2 "Basic Voice User Interface Design Principles": [03-voice-agents](../04-chatbots-and-bots/03-voice-agents.md)
- Chapter 4 "Speech Recognition Technology": [03-voice-agents](../04-chatbots-and-bots/03-voice-agents.md)

**Professional WordPress Plugin Development** (Brad Williams, Justin Tadlock and John James Jacoby, Wiley, 2nd edition, 2020.)

- Chapter 4 "Security and Performance": [04-wordpress-woocommerce](../04-chatbots-and-bots/04-wordpress-woocommerce.md)
- Chapter 12 "REST API": [04-wordpress-woocommerce](../04-chatbots-and-bots/04-wordpress-woocommerce.md)

### Business

**The Mom Test** (Rob Fitzpatrick, 2013. How to run discovery conversations that tell you the truth.)

- Chapter 1 "The Mom Test": [03-discovery-and-scoping](../08-business/03-discovery-and-scoping.md)
- Chapter 3 "Asking Important Questions": [04-automation-as-a-service](../05-automation-n8n/04-automation-as-a-service.md), [03-discovery-and-scoping](../08-business/03-discovery-and-scoping.md)
- Chapter 5 "Commitment and Advancement": [03-discovery-and-scoping](../08-business/03-discovery-and-scoping.md)
- Chapter 6 "Finding Conversations": [04-positioning](../08-business/04-positioning.md)
- Chapter 7 "Choosing Your Customers": [01-productizing](../08-business/01-productizing.md)

**Value-Based Fees** (Alan Weiss, Wiley, 3rd edition, 2021.)

- Appendix B "Questions for Establishing Business Objectives": [03-discovery-and-scoping](../08-business/03-discovery-and-scoping.md)
- Chapter 2 "The Lunacy of Time-and-Materials Models": [04-automation-as-a-service](../05-automation-n8n/04-automation-as-a-service.md), [02-pricing](../08-business/02-pricing.md)
- Chapter 4 "How to Establish Value-Based Fees": [04-automation-as-a-service](../05-automation-n8n/04-automation-as-a-service.md), [02-pricing](../08-business/02-pricing.md)

**Pricing Creativity: A Guide to Profit Beyond the Billable Hour** (Blair Enns, 2018.)

- Whole book: [02-pricing](../08-business/02-pricing.md)

**Hourly Billing Is Nuts** (Jonathan Stark.)

- Whole book: [02-pricing](../08-business/02-pricing.md)

**Built to Sell** (John Warrillow, Portfolio, 2011.)

- Whole book: [01-productizing](../08-business/01-productizing.md)

**Obviously Awesome** (April Dunford, 2019.)

- Whole book: [04-positioning](../08-business/04-positioning.md)

**The Win Without Pitching Manifesto** (Blair Enns, 2010.)

- Whole book: [04-positioning](../08-business/04-positioning.md)

## Papers worth the time

You can be an excellent AI engineer without reading any papers. These are the ones with direct practical consequences, grouped by where they come up in the modules. Start with the four marked "start here".

**Models and prompting**

- [Vaswani et al., 2017, "Attention Is All You Need"](https://arxiv.org/abs/1706.03762) - the transformer. Optional, and interesting.
- [Brown et al., 2020, "Language Models are Few-Shot Learners"](https://arxiv.org/abs/2005.14165) - why examples in the prompt work.
- [Kaplan et al., 2020, "Scaling Laws for Neural Language Models"](https://arxiv.org/abs/2001.08361) - why bigger models keep getting better, and what it costs.
- [Wei et al., 2022, "Chain-of-Thought Prompting Elicits Reasoning in Large Language Models"](https://arxiv.org/abs/2201.11903) - start here. The reasoning result.
- [Wang et al., 2022, "Self-Consistency Improves Chain of Thought Reasoning in Language Models"](https://arxiv.org/abs/2203.11171) - sample several answers and vote.
- [Liu et al., 2023, "Lost in the Middle: How Language Models Use Long Contexts"](https://arxiv.org/abs/2307.03172) - start here. Why stuffing the context window does not work.

**Retrieval**

- [Lewis et al., 2020, "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks"](https://arxiv.org/abs/2005.11401) - start here. The original RAG paper.
- [Reimers and Gurevych, 2019, "Sentence-BERT"](https://arxiv.org/abs/1908.10084) - how sentence embeddings became practical.
- [Karpukhin et al., 2020, "Dense Passage Retrieval for Open-Domain Question Answering"](https://arxiv.org/abs/2004.04906) - dense retrieval beating keyword search.
- [Khattab and Zaharia, 2020, "ColBERT"](https://arxiv.org/abs/2004.12832) - late interaction, the idea behind many rerankers.
- [Gao et al., 2022, "Precise Zero-Shot Dense Retrieval without Relevance Labels" (HyDE)](https://arxiv.org/abs/2212.10496) - query rewriting by generating a hypothetical answer.
- [Malkov and Yashunin, 2016, "Hierarchical Navigable Small World graphs"](https://arxiv.org/abs/1603.09320) - the HNSW index inside pgvector and most vector databases.
- [Cormack, Clarke and Buettcher, 2009, "Reciprocal Rank Fusion"](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf) - the simple merge behind hybrid search.
- [Muennighoff et al., 2022, "MTEB: Massive Text Embedding Benchmark"](https://arxiv.org/abs/2210.07316) - how embedding models are compared.
- [Es et al., 2023, "Ragas: Automated Evaluation of Retrieval Augmented Generation"](https://arxiv.org/abs/2309.15217) - RAG metrics without a labelled dataset.

**Agents**

- [Yao et al., 2022, "ReAct: Synergizing Reasoning and Acting in Language Models"](https://arxiv.org/abs/2210.03629) - start here. The reason and act loop every agent uses.
- [Schick et al., 2023, "Toolformer"](https://arxiv.org/abs/2302.04761) - models learning when to call tools.
- [Shinn et al., 2023, "Reflexion"](https://arxiv.org/abs/2303.11366) and [Madaan et al., 2023, "Self-Refine"](https://arxiv.org/abs/2303.17651) - agents critiquing and retrying their own work.
- [Wang et al., 2023, "Plan-and-Solve Prompting"](https://arxiv.org/abs/2305.04091) - plan first, then execute.
- [Kim et al., 2023, "An LLM Compiler for Parallel Function Calling"](https://arxiv.org/abs/2312.04511) - running independent tool calls in parallel.
- [Park et al., 2023, "Generative Agents"](https://arxiv.org/abs/2304.03442) and [Packer et al., 2023, "MemGPT"](https://arxiv.org/abs/2310.08560) - memory designs for long running agents.
- [Du et al., 2023, "Improving Factuality and Reasoning in Language Models through Multiagent Debate"](https://arxiv.org/abs/2305.14325) - when several agents help.
- [Deng et al., 2023, "Mind2Web"](https://arxiv.org/abs/2306.06070) and [Zhou et al., 2023, "WebArena"](https://arxiv.org/abs/2307.13854) - how browser agents are measured, and how often they still fail.

**Evaluation**

- [Zheng et al., 2023, "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena"](https://arxiv.org/abs/2306.05685) - what model graders get right and the biases they have.

**Security**

- [Greshake et al., 2023, "Not what you've signed up for"](https://arxiv.org/abs/2302.12173) - indirect prompt injection, the attack every client system is exposed to.
- [Debenedetti et al., 2025, "Defeating Prompt Injections by Design"](https://arxiv.org/abs/2503.18813) and [Beurer-Kellner et al., 2025, "Design Patterns for Securing LLM Agents against Prompt Injections"](https://arxiv.org/abs/2506.08837) - architecture level defences.

**Cost, latency, and serving**

- [Chen, Zaharia and Zou, 2023, "FrugalGPT"](https://arxiv.org/abs/2305.05176) - model cascades and routing to cut cost.
- [Kwon et al., 2023, "Efficient Memory Management for Large Language Model Serving with PagedAttention"](https://arxiv.org/abs/2309.06180) - the idea behind vLLM.
- [Leviathan, Kalman and Matias, 2022, "Fast Inference from Transformers via Speculative Decoding"](https://arxiv.org/abs/2211.17192) - why some providers are much faster than others.

**Fine tuning and multimodal**

- [Hu et al., 2021, "LoRA"](https://arxiv.org/abs/2106.09685) and [Dettmers et al., 2023, "QLoRA"](https://arxiv.org/abs/2305.14314) - cheap fine tuning on one GPU.
- [Radford et al., 2022, "Robust Speech Recognition via Large-Scale Weak Supervision"](https://arxiv.org/abs/2212.04356) - the Whisper paper, behind most speech to text.

## Security

- **OWASP Top 10 for LLM Applications** - the standard reference. Read it once properly, then use it as a checklist.
- **Current writing on indirect prompt injection and the lethal trifecta.** This area moves quickly, so search for recent material rather than relying on a bookmark.

## Specifications

- **The Model Context Protocol specification** and the official SDK docs.
- **JSON Schema**, specifically the validation keywords, since you will write a lot of schemas.

## How to keep current without drowning

The volume of AI content is enormous and most of it is noise. A sustainable approach:

- Follow the release notes and changelogs of the two providers you actually use. Everything else is secondary.
- Follow three or four engineers who build things and write about what broke, rather than commentators.
- Ignore benchmark discourse. Your eval set is the only benchmark that matters to your clients.
- When something new appears, wait a month. If it is still being used by people building real systems, look at it then.
- Budget two hours a week. Not more. The time is better spent building.

## Hands on practice

Nothing on this list matters more than shipping the projects. Reading about retrieval for a week teaches you less than building one bad RAG pipeline and fixing it.
