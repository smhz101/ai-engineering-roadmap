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

## Audio

- **Transcription.** Mature and cheap. Use it for call recordings, voice notes, and meetings. In markets where customers send voice notes rather than typing, transcription is the entry point to the whole conversation.
- **Diarisation**, identifying who spoke when, for call analysis.
- **Text to speech** for voice agents and accessibility.
- **Language and accent** matter a great deal. Test with the client's real audio. Accuracy on accented English and on code mixed speech, such as Urdu and English together, is much lower than on clean studio English, and that gap decides whether a project is feasible.

A commercially useful pattern: transcribe sales or support calls, then run extraction and analysis over the transcript. Summary, action items, objections raised, compliance check. The transcription is cheap, the analysis is where the value is, and the client has a pile of recordings they have never been able to use.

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
    A[File in] --> B{Type?}
    B -- PDF --> C{Has a text layer?}
    C -- yes --> D[Direct text extraction]
    C -- no --> E[OCR or vision model per page]
    B -- image --> E
    B -- docx --> D
    D --> F[Normalise to markdown, keep structure]
    E --> F
    F --> G[Extract fields against a schema]
    G --> H["Validate: schema, then business rules,<br/>then arithmetic"]
    H --> I{Valid and confident?}
    I -- yes --> J[Write to the system of record]
    I -- no --> K["Human review queue<br/>with the extracted draft"]
    J --> L[Keep the source file and page reference]
    K --> L
```

Always keep the source file and the page reference. When someone disputes an extracted figure, you need to show them the original.

## Cost

Images cost more than text, sometimes considerably, and a 40 page scanned document processed as images is a real expense. Optimise by:

- resizing before sending
- using the text layer where one exists
- routing only the pages that need vision to vision
- caching by file hash, so a re upload does not reprocess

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
