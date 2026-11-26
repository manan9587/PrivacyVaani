# Hospital Voice Tool

Scaler × Wispr Flow · Build for Bharat · Round 2  
Theme: Healthcare access

A voice-first prototype for discovering where hospital records go, who can see them, and which copies remain. It produces a draft data handling register for human review.

## Run the prototype

Requires Docker with Docker Compose. From this repository's root:

```sh
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). The setup screen opens without accounts, environment variables or API keys. The container only serves the static files and binds to the local machine.

For reviewers with Python 3 but no Docker:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

## Try the main flow

1. Choose Gujarati and Pharmacy. Enter sample names such as Demo Hospital and Demo Pharmacist.
2. Start the interview. The app asks how long the H1 register is kept. Give a sample answer such as “3 years” and save it. The next question asks when that period starts.
3. For the WhatsApp question, choose Yes and save. The app asks whose phone or group is used and who can see the copy. Choosing No or Unsure omits that follow-up.
4. Type some of an answer, reload the page, and select **Resume**. The draft answer reappears in the same browser profile.
5. Select **Review register so far** or finish the interview, then select **Download CSV**. The draft marks skipped, unsure, and unanswered items for review.

Use **Play question** to replay a prompt. To dictate, enable the microphone in the app and allow browser access. You can also use Wispr Flow or device dictation in the answer box. With compatible browser dictation, **Hands-free mode** listens after a question and supports spoken commands to save, repeat or pause. The equivalent buttons and keyboard input remain available.

## Dependencies and limits

- Prompt playback uses the browser's speech synthesis and depends on available Gujarati, Hindi, Marathi and Kannada voices.
- Browser dictation depends on microphone access, language support and the browser's recognition provider. The provider may process audio remotely. Wispr Flow and OS dictation use their own services. There is no application backend, LLM, or runtime API key.
- The app stores answer text and unfinished drafts in browser storage. Closing or refreshing the tab preserves them in the same browser profile. Clearing site data removes drafts. Avoid using real patient identifiers in the prototype.
- The 16-question pack was reconstructed from the previous hospital brief and H1 example. The CSV preserves the reported answer. It supports discovery and review and does not certify compliance.

## Automated checks

Run `node --test checks.mjs` with Node.js 20 or newer. The checks cover the 20 department/language paths, conditional follow-ups, draft recovery, and CSV output.
