# 01. When To Fine Tune, and When Not To

Clients ask for fine tuning because it sounds like the serious option. Usually it is the wrong one. Knowing when it is right, and being able to explain the difference, is worth more than knowing how to do it.

## What fine tuning does and does not do

**Does well:**

- Teach a consistent output format, especially an unusual one
- Teach a tone or voice, such as a brand's writing style
- Teach a domain specific classification task to high accuracy
- Reduce prompt length, by baking in instructions and examples, which lowers cost and latency per call
- Improve reliability on a narrow, repetitive task

**Does poorly:**

- Teach new facts. The model may produce the right shape of answer with the wrong content, which is worse than not knowing.
- Keep up with changing information. Every content change means retraining.
- Provide citations. There is no source to cite.

The rule to give clients: **RAG for knowledge, fine tuning for behaviour.**

## The decision sequence

Work through this in order and stop at the first thing that works.

1. **Better prompt.** Clearer specification, explicit rules, a schema. Fixes most problems.
2. **Few shot examples.** Three to five well chosen examples covering edge cases. Fixes most of what remains.
3. **Decomposition.** Split the task into two reliable calls.
4. **A better model.** Sometimes the honest answer.
5. **RAG**, if the problem is missing knowledge.
6. **Fine tuning**, if the problem is behaviour that prompting cannot reach, and you have the data.

Most teams that fine tune skipped steps 1 to 3. Do them first, with measurements, so you can show the client why fine tuning is or is not justified.

The sequence as a decision tree, where every "fixed?" check means a measured result on your eval set, not an impression:

```mermaid
flowchart TD
    S1["1. Better prompt"] --> C1{"Fixed?"}
    C1 -- Yes --> Stop["Stop and ship"]
    C1 -- No --> S2["2. Few shot examples"]
    S2 --> C2{"Fixed?"}
    C2 -- Yes --> Stop
    C2 -- No --> S3["3. Decomposition"]
    S3 --> C3{"Fixed?"}
    C3 -- Yes --> Stop
    C3 -- No --> S4["4. A better model"]
    S4 --> C4{"Fixed?"}
    C4 -- Yes --> Stop
    C4 -- No --> Q5{"Is the problem missing knowledge?"}
    Q5 -- Yes --> S5["5. RAG"]
    S5 --> C5{"Fixed?"}
    C5 -- Yes --> Stop
    C5 -- No --> Q6
    Q5 -- No --> Q6{"Behaviour prompting cannot reach, and you have the data?"}
    Q6 -- Yes --> S6["6. Fine tuning"]
    Q6 -- No --> NotYet["Do not fine tune yet"]
```

## When it genuinely pays

- **High volume, narrow task.** Classifying 100,000 documents a month. A fine tuned small model at a fraction of the prompt length can be dramatically cheaper than a frontier model, and faster.
- **Format compliance that structured output cannot express.** A legacy system expecting an idiosyncratic text format.
- **Voice that few shot cannot reach.** A publisher whose house style is specific and whose volume justifies the work.
- **Domain language.** Specialist vocabulary where a general model underperforms consistently and measurably.
- **Latency.** A smaller fine tuned model with a short prompt can be several times faster.

Note the pattern: the win is usually cost and latency at volume, not capability.

## What it requires

- **Data.** Hundreds to thousands of input and output pairs, of consistent quality. Collecting and cleaning this is most of the work and most of the cost. Garbage in produces a model confidently reproducing your garbage.
- **A held out test set**, never used in training, for honest evaluation.
- **Your existing eval harness.** Fine tuning without evals is unmeasurable.
- **Maintenance.** Retraining when the task or the base model changes.
- **A plan for base model deprecation.** A fine tuned model is tied to its base, and bases get retired.

> [!WARNING]
> Hosted fine tuning can disappear, not only the base model. OpenAI shut down its self serve fine tuning API and dashboard on 15 December 2026; models already trained there keep serving inference only until their base models are retired. Keep your cleaned dataset and training scripts so you can retrain somewhere else.

## The data preparation discipline

Your training data defines the model's behaviour, so:

- Deduplicate. Repeated examples skew the result.
- Remove inconsistencies. If two examples give different outputs for equivalent inputs, the model learns noise.
- Balance the classes for classification tasks.
- Include edge cases, but in realistic proportion.
- Strip personal data.
- Hold out 10 to 20 percent, selected randomly, and never look at it until you evaluate.

Where you source data: your own production logs with human corrections applied is the best source by far. Which is another reason to log everything from day one.

The same discipline as a pipeline, in the order above:

```mermaid
flowchart TD
    Logs["Production logs with human corrections"] --> Dedup["Deduplicate"]
    Dedup --> Incons["Remove inconsistencies"]
    Incons --> Balance["Balance the classes"]
    Balance --> Edge["Include edge cases in realistic proportion"]
    Edge --> PII["Strip personal data"]
    PII --> Split{"Random split"}
    Split -- "80 to 90 percent" --> Train["Training set"]
    Split -- "10 to 20 percent" --> Held["Held out test set, untouched"]
    Train --> FT["Fine tune"]
    FT --> Eval["Evaluate with your eval harness"]
    Held --> Eval
```

> [!IMPORTANT]
> Deduplicate before you split, and treat near duplicates (the same ticket with a different order number) as duplicates. Otherwise copies of training examples leak into the held out set and the score you show the client is inflated.

## Lighter alternatives worth knowing

- **Parameter efficient tuning**, such as LoRA adapters, for open weight models. Much cheaper than full fine tuning, and you can keep several task specific adapters over one base.
- **Embedding model fine tuning.** Often a better investment than generation fine tuning for RAG, because retrieval quality is usually the bottleneck. Training an embedding model on your own query and document pairs can lift recall meaningfully.
- **Distillation.** Use a frontier model to generate high quality outputs, then fine tune a small model on them. A practical route to cheap, fast, task specific models.

> [!NOTE]
> Read the frontier provider's usage terms before you distill from its outputs. Some providers restrict using their outputs to train models that compete with theirs, and a client's legal team will ask.

## Explaining it to a client

When a client asks for fine tuning, ask what outcome they want. Usually it is "it should know our products" or "it should sound like us". The first is RAG and the second is a prompt. Say so, show them a prototype, and keep fine tuning in reserve as a later optimisation with a measured business case.

If they still want it, scope the data collection honestly. Fine tuning projects fail on data, not on training.

## From the books

- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 7 "Finetuning": works through when finetuning is worth it and when RAG is the better answer, then explains why memory is the bottleneck in training and how parameter efficient methods such as LoRA get around it. Good backing for the RAG versus fine tuning conversation with a client.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 8 "Dataset Engineering": treats the training data as the real product, covering data quality, coverage, quantity, synthetic data, and processing steps such as deduplication. It is the long form of this module's data preparation section.
- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 10 "Creating Text Embedding Models": shows how embedding models are trained and fine tuned with contrastive learning. Read it before exercise 5, since it explains why query and document pairs are the training signal.
- **LLM Engineer's Handbook** (Paul Iusztin and Maxime Labonne, Packt, 2024), Chapter 5 "Supervised Fine-Tuning": builds an instruction dataset, then compares full fine tuning, LoRA, and QLoRA on an 8B open weight model. The most hands on of the four if you want working training code.

## Exercise

1. Take one task where you currently use a frontier model with a long prompt. Measure accuracy, cost, and latency.
2. Collect 300 to 500 real input and output pairs for it from your logs, cleaned and deduplicated, with a held out 20 percent.
3. Fine tune a small model and evaluate against the held out set with your existing harness.
4. Compare: accuracy, cost per call, p95 latency, and total cost including the training and data work. Decide honestly whether it was worth it.
5. Separately, try fine tuning an embedding model on 200 query and document pairs from a RAG project, and measure recall at 5 before and after.

## You are done when

- You can talk a client through the RAG versus fine tuning decision with a concrete example.
- You have fine tuned something once, measured it, and formed your own view on when it pays.
- You know that embedding fine tuning is often the better lever for RAG.

## References

**Papers**

- [Hu et al., 2021, "LoRA: Low-Rank Adaptation of Large Language Models"](https://arxiv.org/abs/2106.09685) - the original adapter method: freeze the base weights and train small low rank matrices.
- [Dettmers et al., 2023, "QLoRA: Efficient Finetuning of Quantized LLMs"](https://arxiv.org/abs/2305.14314) - LoRA on a 4 bit quantised base, which is what makes fine tuning fit on a single GPU.

**Official docs**

- [LoRA (Hugging Face PEFT)](https://huggingface.co/docs/peft/developer_guides/lora) - configuring LoRA, and merging or keeping adapters separate over one base.
- [SFT Trainer (Hugging Face TRL)](https://huggingface.co/docs/trl/main/en/sft_trainer) - the standard supervised fine tuning loop, including training PEFT adapters.
- [Model optimization (OpenAI API)](https://developers.openai.com/api/docs/guides/model-optimization) - states the shutdown of OpenAI's self serve fine tuning and what happens to existing fine tuned models.

**Articles and guides**

- [Training and Finetuning Embedding Models with Sentence Transformers](https://huggingface.co/blog/train-sentence-transformers) - Tom Aarsen's walkthrough for fine tuning an embedding model on your own pairs, the lever in exercise 5.
