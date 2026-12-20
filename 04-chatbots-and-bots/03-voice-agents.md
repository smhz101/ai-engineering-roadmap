# 03. Voice Agents

Voice is now viable for real customer interactions, and it is a high value service to offer because most agencies cannot deliver it.

## Two architectures

**Cascaded pipeline.** Speech to text, then the model, then text to speech. Three components you control independently. You can use your existing RAG and tools unchanged, swap any stage, and inspect the transcript at every step. Higher latency, typically 1.5 to 3 seconds end to end if well tuned.

**Speech to speech.** A single model takes audio in and produces audio out. Much lower latency, often under a second, and far better at handling tone, interruption, and natural pacing. Less control, harder to integrate with existing tool stacks, and the transcript is a by product rather than the source of truth.

Start with cascaded. It reuses everything you have already built and it is debuggable. Move to speech to speech when latency is the binding constraint, which in practice means phone calls.

## Latency is the product

A human conversation has roughly 200 to 500 ms of turn taking gap. Above about 1.5 seconds, a voice agent feels broken, and callers start talking over it.

Budget:

```
end of user speech detected      200 ms   (voice activity detection)
speech to text                   150 ms   (streaming, partial results)
retrieval and tools              300 ms   (keep this tight)
first token from the model       400 ms
text to speech first audio       200 ms
---------------------------------------
perceived latency              ~1250 ms
```

Techniques to stay inside it:

- **Stream everything.** Transcribe as they speak, generate as the transcript finishes, synthesise as tokens arrive. Nothing waits for a complete previous stage.
- **Sentence level TTS.** Start speaking the first sentence while the model is still writing the second.
- **Speculative start.** Begin retrieval on the partial transcript before the user finishes.
- **Filler phrases.** "Let me check that for you" while a slow tool runs. Natural and effective, used sparingly.
- **Use a fast model.** Voice is the wrong place for a reasoning model.
- **Keep the prompt small.** Every token of input is latency.

## Conversation design for voice

Voice is not chat with audio. Different constraints entirely.

- **No lists.** "Here are five options" does not work in audio. Offer two, then ask.
- **Short turns.** Two sentences. Then stop and let them speak.
- **Confirm before acting.** "I will cancel order 10432, is that right?" Mishearing is routine and the cost of a wrong action is high.
- **Spell back critical data.** Order numbers, emails, postcodes. Read digits individually.
- **Handle interruption.** Barge in support is essential. If the user starts speaking, stop the audio immediately.
- **Handle silence.** After a few seconds, prompt once. After more, offer to transfer or end.
- **Plan for noise and accents.** Test with the actual accents of the client's customers, not with your own clear studio voice. For Pakistani, Indian, and Gulf English this matters a lot and many ASR systems degrade.
- **Always offer a transfer to a human**, and make it work on the first request.

## Telephony

For phone calls you need a telephony provider for inbound and outbound numbers, and a media stream into your pipeline. Points to plan for:

- DTMF input, since some users will press buttons regardless of what you say
- Call recording consent, which is a legal requirement in many jurisdictions and varies by country
- Voicemail detection for outbound calls
- Warm transfer to a human agent, passing the transcript and the reason
- Regional number availability and regulatory requirements, which differ significantly by country

## Cost

Voice costs more than text, often substantially. Price per minute, and model it before quoting:

```
per minute cost = telephony + speech to text + model tokens + text to speech
```

An agent that takes 4 minutes to resolve a query may cost many times what a chat resolution costs. Compare against the client's current cost per call handled by a human, which is usually the number that makes the business case. That comparison is the whole pitch.

## Exercise

1. Build a cascaded voice agent in the browser: microphone in, streaming transcription, your existing RAG pipeline, streaming TTS out.
2. Instrument every stage and produce a latency breakdown. Find your slowest stage and fix it.
3. Implement barge in. Confirm that speaking while the agent talks cuts it off within 200 ms.
4. Add confirmation and spell back for one destructive action.
5. Test with three people with different accents and record where transcription failed.
6. Build the per minute cost model for a real use case and compare against a human agent's cost.

## You are done when

- You have a working voice agent under 1.5 seconds perceived latency.
- Barge in, silence handling, confirmation, and human transfer all work.
- You can quote a voice project per minute with a defensible cost model.
