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

## The data preparation discipline

Your training data defines the model's behaviour, so:

- Deduplicate. Repeated examples skew the result.
- Remove inconsistencies. If two examples give different outputs for equivalent inputs, the model learns noise.
- Balance the classes for classification tasks.
- Include edge cases, but in realistic proportion.
- Strip personal data.
- Hold out 10 to 20 percent, selected randomly, and never look at it until you evaluate.

Where you source data: your own production logs with human corrections applied is the best source by far. Which is another reason to log everything from day one.

## Lighter alternatives worth knowing

- **Parameter efficient tuning**, such as LoRA adapters, for open weight models. Much cheaper than full fine tuning, and you can keep several task specific adapters over one base.
- **Embedding model fine tuning.** Often a better investment than generation fine tuning for RAG, because retrieval quality is usually the bottleneck. Training an embedding model on your own query and document pairs can lift recall meaningfully.
- **Distillation.** Use a frontier model to generate high quality outputs, then fine tune a small model on them. A practical route to cheap, fast, task specific models.

## Explaining it to a client

When a client asks for fine tuning, ask what outcome they want. Usually it is "it should know our products" or "it should sound like us". The first is RAG and the second is a prompt. Say so, show them a prototype, and keep fine tuning in reserve as a later optimisation with a measured business case.

If they still want it, scope the data collection honestly. Fine tuning projects fail on data, not on training.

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
