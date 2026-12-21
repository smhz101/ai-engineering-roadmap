# 03. Voice Agents

Voice is now viable for real customer interactions, and it is a high value service to offer because most agencies cannot deliver it.

## Two architectures

**Cascaded pipeline.** Speech to text, then the model, then text to speech. Three components you control independently. You can use your existing RAG and tools unchanged, swap any stage, and inspect the transcript at every step. Higher latency, typically 1.5 to 3 seconds end to end if well tuned.

**Speech to speech.** A single model takes audio in and produces audio out. Much lower latency, often under a second, and far better at handling tone, interruption, and natural pacing. Less control, harder to integrate with existing tool stacks, and the transcript is a by product rather than the source of truth.

Start with cascaded. It reuses everything you have already built and it is debuggable. Move to speech to speech when latency is the binding constraint, which in practice means phone calls.

Side by side, the difference is where the text lives:

```mermaid
flowchart LR
    subgraph C["Cascaded pipeline, 1.5 to 3 s"]
        A1["Caller audio"] --> STT["Speech to text"]
        STT --> LLM["Model with your RAG and tools"]
        LLM --> TTS["Text to speech"]
        TTS --> O1["Audio out"]
        STT -.-> T1["Transcript is the source of truth"]
    end
    subgraph S["Speech to speech, often under 1 s"]
        A2["Caller audio"] --> RT["Single audio in, audio out model"]
        RT --> O2["Audio out"]
        RT -.-> T2["Transcript is a by product"]
    end
```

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

> [!NOTE]
> The first line of the budget is a tuning decision, not a fixed cost. End of speech is detected by waiting for a stretch of silence: set it short and the agent cuts in while a caller pauses in the middle of reading an order number; set it long and every turn feels slow. Tune it per use case, and lengthen it on turns where you have just asked for digits or an email.

Streaming means the stages overlap instead of running one after another:

```mermaid
sequenceDiagram
    participant U as Caller
    participant S as Speech to text
    participant R as Retrieval and tools
    participant L as Model
    participant T as Text to speech
    U->>S: Audio, streamed while speaking
    S->>R: Partial transcript, speculative retrieval starts
    U->>S: Silence, end of speech detected
    S->>L: Final transcript
    R-->>L: Context
    L->>T: First sentence
    T-->>U: First audio plays
    L->>T: Second sentence, while the first is playing
    T-->>U: More audio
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

Barge in and silence handling are a small state machine. Write it as one, in code:

```mermaid
stateDiagram-v2
    [*] --> Listening
    Listening --> Thinking: end of speech detected
    Thinking --> Speaking: first audio ready
    Speaking --> Listening: turn finished
    Speaking --> Listening: user speaks, stop audio now
    Listening --> PromptedOnce: silence for a few seconds
    PromptedOnce --> Thinking: user speaks
    PromptedOnce --> OfferTransferOrEnd: more silence
    Listening --> Transfer: user asks for a human
    OfferTransferOrEnd --> Transfer
    OfferTransferOrEnd --> [*]
    Transfer --> [*]
```

## Telephony

For phone calls you need a telephony provider for inbound and outbound numbers, and a media stream into your pipeline. Points to plan for:

- DTMF input, since some users will press buttons regardless of what you say
- Call recording consent, which is a legal requirement in many jurisdictions and varies by country
- Voicemail detection for outbound calls
- Warm transfer to a human agent, passing the transcript and the reason
- Regional number availability and regulatory requirements, which differ significantly by country

> [!WARNING]
> Barge in over the phone has a trap: stopping your text to speech is not enough, because audio you already streamed to the telephony provider is buffered there and keeps playing. With Twilio Media Streams you must also send a `clear` message, which empties Twilio's buffer. Use `mark` messages to learn which audio actually reached the caller, so the conversation history does not claim the agent said words the caller never heard.

> [!TIP]
> Phone audio arrives as 8 kHz mu-law, a much narrower signal than your laptop microphone. Choose a speech to text model and settings meant for telephony audio, and run your accent tests over a real phone line, not in the browser.

## Cost

Voice costs more than text, often substantially. Price per minute, and model it before quoting:

```
per minute cost = telephony + speech to text + model tokens + text to speech
```

An agent that takes 4 minutes to resolve a query may cost many times what a chat resolution costs. Compare against the client's current cost per call handled by a human, which is usually the number that makes the business case. That comparison is the whole pitch.

> [!WARNING]
> With speech to speech models, check how the provider bills the conversation history. If earlier audio stays in context and is billed again on every turn, the cost of minute ten is higher than the cost of minute one, and a flat per minute estimate taken from a short test call will undercount long calls. Model cost against your real call length distribution.

## From the books

- **Designing Voice User Interfaces** (Cathy Pearl, O'Reilly, 2016), Chapter 2 "Basic Voice User Interface Design Principles": written from years of IVR and voice app work, it covers confirmation strategies, error recovery, and how to design for misrecognition. The advice on when to confirm explicitly versus implicitly is the detail behind "confirm before acting" above.
- **Designing Voice User Interfaces** (Cathy Pearl, O'Reilly, 2016), Chapter 4 "Speech Recognition Technology": explains how speech recognition works and where it fails, from a designer's point of view. Knowing the failure modes helps you decide which errors to design around (confirmation, spell back, reprompts) rather than hope a better model fixes.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 9 "Inference Optimization": defines time to first token and time per output token and the techniques that move them. In a voice agent, time to first token is the number inside your 400 ms model budget line.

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

## References

**Official docs**

- [Getting started with the Realtime API](https://developers.openai.com/api/docs/guides/realtime) - OpenAI's speech to speech API over WebRTC in the browser or WebSocket on the server, with turn detection settings.
- [Media Streams Overview](https://www.twilio.com/docs/voice/media-streams) - how to get live call audio into your pipeline over WebSockets, including bidirectional streams.
- [Media Streams - WebSocket Messages](https://www.twilio.com/docs/voice/media-streams/websocket-messages) - the audio format, and the `clear` and `mark` messages you need for barge in.
- [LiveKit Agents](https://docs.livekit.io/agents/) - an open source framework for STT, model, and TTS pipelines and realtime models, with turn detection and telephony.
- [Pipecat](https://github.com/pipecat-ai/pipecat) - open source Python framework for voice agents that lets you swap speech, model, and speech to speech providers.

**Papers**

- [Stivers et al., 2009, "Universals and cultural variation in turn-taking in conversation"](https://pmc.ncbi.nlm.nih.gov/articles/PMC2705608) - the study across ten languages behind the 200 ms turn taking figure.
