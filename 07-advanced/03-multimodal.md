# 03. Multimodal: Images, Audio, and Documents

Text is the default, but a large share of real business data is not text. This is often where the easiest wins are, because the alternative is manual data entry.

## Vision

Current models read images well. Practical uses that clients pay for:

- **Document extraction** from scans and photographs: invoices, receipts, delivery notes, forms, ID documents, handwritten notes. This is the highest value use by a distance, because it replaces manual typing.
- **Product image handling**: generating descriptions, alt text, categorisation, detecting poor quality listings.
- **Screenshot support**: a customer sends a photo of an error, the bot reads it and responds. Enormously useful in support, and almost nobody implements it.
- **Visual QA**: checking that a rendered page or a print proof matches a spec.
- **Chart and table reading** from images and PDFs.

Practical notes:

- **Resolution matters.** Too low and text is unreadable, too high and you pay for tokens you do not need. Images are tokenised by area, so resize sensibly before sending.
- **Multiple pages**: send pages as separate images rather than one giant composite, and label each with its page number.
- **Ask for structured output.** Vision extraction without a schema is the same mistake as text extraction without a schema.
- **Verify arithmetic.** A model reading an invoice may transcribe the line items correctly and get the total wrong. Recompute the total in code and compare.
- **Confidence and review.** Route low confidence extractions to a human queue. For financial documents this is mandatory, not optional.
- **Handwriting** is variable. Test on the client's actual handwriting samples before promising anything.

> [!NOTE]
> As an example of tokenising by area: Claude counts an image as one token per 28 x 28 pixel block, and images above the model's limit (1,568 or 2,576 pixels on the long edge, depending on the model) are downscaled before processing. Sending a 4,000 pixel phone photo buys no extra detail, only upload time, so resize to the limit yourself and you control what is lost.

> [!IMPORTANT]
> Do the arithmetic check with a decimal type (PHP `bcmath`, Python `Decimal`, integer cents), not floats. Float rounding makes correct invoices fail the comparison, and a check that cries wolf gets switched off.

## Audio

- **Transcription.** Mature and cheap. Use it for call recordings, voice notes, and meetings. In markets where customers send voice notes rather than typing, transcription is the entry point to the whole conversation.
- **Diarisation**, identifying who spoke when, for call analysis.
- **Text to speech** for voice agents and accessibility.
- **Language and accent** matter a great deal. Test with the client's real audio. Accuracy on accented English and on code mixed speech, such as Urdu and English together, is much lower than on clean studio English, and that gap decides whether a project is feasible.

> [!WARNING]
> Hosted transcription APIs cap file size (OpenAI's transcription endpoint takes files up to 25 MB), and an hour of uncompressed call audio is well over that. Compress or split long recordings, and split on silences rather than at fixed byte offsets so words are not cut in half.

A commercially useful pattern: transcribe sales or support calls, then run extraction and analysis over the transcript. Summary, action items, objections raised, compliance check. The transcription is cheap, the analysis is where the value is, and the client has a pile of recordings they have never been able to use.

The call analysis pattern:

```mermaid
flowchart LR
    Rec["Call recording"] --> Tr["Transcription, with diarisation"]
    Tr --> An["Extraction and analysis over the transcript"]
    An --> Sum["Summary"]
    An --> Act["Action items"]
    An --> Obj["Objections raised"]
    An --> Comp["Compliance check"]
```

## Documents

Documents are the messiest input and the most common.

**PDF with a text layer:** extract directly. Fast and cheap. Always check whether a text layer exists before assuming.

**Scanned PDF:** OCR, or send page images to a vision model. Vision models now often outperform traditional OCR on complex layouts, at higher cost.

**Mixed:** check per page, since a document can have both.

**Complex layouts:** multi column, tables spanning pages, forms, footnotes. Traditional extraction mangles reading order. A vision model handles layout better. For high volume, a layout aware document processing service may beat both.

**Tables:** the hardest part. Extract to markdown or to structured rows, and verify totals. Never let a table be split across chunks for RAG.

Pipeline that works:

```mermaid
flowchart TD
    In["File in"] --> Detect["Detect type and whether a text layer exists"]
    Detect --> Route1{"Route"}
    Route1 --> Direct["Direct extraction"]
    Route1 --> OCR["OCR"]
    Route1 --> Vision["Vision model"]
    Direct --> Norm["Normalise to markdown with structure preserved"]
    OCR --> Norm
    Vision --> Norm
    Norm --> Extract["Extract structured fields with a schema"]
    Extract --> Validate["Validate: schema, then business rules, then arithmetic"]
    Validate --> Route2{"Route"}
    Route2 --> Accepted["Accepted"]
    Route2 --> Review["Needs human review"]
    Accepted --> Store["Store, with the source file and the page reference kept"]
    Review --> Store
```

Always keep the source file and the page reference. When someone disputes an extracted figure, you need to show them the original.

## Cost

Images cost more than text, sometimes considerably, and a 40 page scanned document processed as images is a real expense. Optimise by:

- resizing before sending
- using the text layer where one exists
- routing only the pages that need vision to vision
- caching by file hash, so a re upload does not reprocess

Put together, the cost controls form a gate in front of the vision model:

```mermaid
flowchart TD
    Up["Upload"] --> Hash["Hash the file"]
    Hash --> Seen{"Hash seen before?"}
    Seen -- Yes --> Cached["Return the cached result"]
    Seen -- No --> Page{"For each page: text layer?"}
    Page -- Yes --> Text["Use the text layer"]
    Page -- No --> Resize["Resize the page image"]
    Resize --> Vis["Send to vision"]
```

> [!NOTE]
> A PDF sent whole to a model API is not always cheap text. Claude's PDF support, for example, converts every page to an image and extracts its text, and sends both, so each page is billed as an image even when a text layer exists. For text layer pages, extract the text yourself and send only the pages that need vision.

## From the books

- **Hands-On Large Language Models** (Jay Alammar and Maarten Grootendorst, O'Reilly, 2024), Chapter 9 "Multimodal Large Language Models": explains how images are turned into embeddings a language model can use, with CLIP style models and image captioning and visual question answering as examples. It demystifies why resolution and image size change both cost and accuracy.
- **AI Engineering** (Chip Huyen, O'Reilly, 2025), Chapter 10 "AI Engineering Architecture and User Feedback": builds up an application architecture step by step, including routing, guardrails, and caching, and covers collecting user feedback. Read it for the routing, caching, and human review parts of the document pipeline.

## Exercise

1. Build a document extraction pipeline that handles all three PDF cases and routes correctly.
2. Extract structured data from 20 real documents, measure field level accuracy, and implement the arithmetic verification.
3. Build the human review queue for low confidence extractions, usable by a non technical person.
4. Add inbound image support to a support bot: a customer sends a photo of an error, the bot responds usefully.
5. Transcribe a real call and run extraction over the transcript: summary, action items, objections.
6. Test transcription on accented and code mixed audio and record the accuracy honestly.

## You are done when

- You have a document pipeline with validation, arithmetic checks, and a review queue.
- Your support bots accept images.
- You can quote a document processing project with a realistic per document cost.

## References

**Official docs**

- [Vision (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/vision) - how images are tokenised and the size limits above which they are downscaled.
- [PDF support (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/pdf-support) - how PDFs are processed page by page, with the page and request size limits.
- [File transcription (OpenAI API)](https://developers.openai.com/api/docs/guides/speech-to-text) - speech to text endpoints, file size limits, and speaker diarisation.

**Papers**

- [Radford et al., 2022, "Robust Speech Recognition via Large-Scale Weak Supervision"](https://arxiv.org/abs/2212.04356) - the Whisper paper, including how accuracy varies by language, which is the gap this module warns about.
