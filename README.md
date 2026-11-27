# Hospital Voice Tool

Scaler × Wispr Flow · Build for Bharat · Round 2
Theme: Healthcare access

Patient records travel: a prescription reaches the pharmacy, a phone, the hospital system and the insurer.
The staff who know where they go are busy, think in their own language and will not fill a long form.
This app **asks them aloud, one question at a time, and writes a draft data handling register from what they say**,
with the entries that need attention listed first.

It is a discovery aid. It does not certify compliance with any law.

## Start it

```sh
docker compose up --build
```

Open <http://localhost:8080>. Use `localhost`, not an IP address: browsers allow the microphone only on
`localhost` or `https`. No account and **no key is needed**.

Without Docker (Python 3.10 or newer, no packages to install):

```sh
python server.py
```

## Try it in one minute

1. Keep **English** and **Pharmacy**, choose **Microphone, hands free**, press **Start interview**.
2. The app asks how long the H1 register is kept. Say “two years”, then stop.
3. It shows what it understood and moves on after three seconds (six with Wispr Flow or the keyboard).
   Say “no” during that time to answer again.
4. At the WhatsApp question say “yes, on the work phone”. A follow up question appears.
5. Finish. The register lists the two year retention and the WhatsApp copy first. Download CSV or print.

What to say at every question, and ways to try to break it: [VOICE_TEST.md](VOICE_TEST.md).

Using Wispr Flow, device dictation or typing? Choose **Wispr Flow or keyboard**. The cursor stays in the answer
box, so dictation lands there; after a short pause the app takes the answer and moves on. Wispr Flow gives a web
page no signal when it starts, so the app also notices the sound of talking and holds the countdown until the
words arrive. This needs microphone permission on a laptop. A key press holds it too.

Say on its own: `skip`, `repeat`, `back`, `pause` or `finish`. While the answer is waiting, `no` reopens a written
answer. End with `bas` or `that's all` to close an answer at once. Gujarati, Hindi, Marathi and Kannada words
for these are understood too.

## How speech works

| Job | With a Gemini key | Without a key |
|---|---|---|
| Hearing | The browser records, the server sends the clip to `gemini-3.5-transcribe` | The browser's own speech recognition (Chrome or Edge), or typing |
| Speaking | Recorded clips in `site/audio/` when present | The same clips; the browser's voice for anything not recorded |

If Gemini refuses a clip (a quota, for example) or cannot be reached, the app switches to the browser's own
recognition and carries on.

To use Gemini, copy `.env.example` to `.env`, set `GEMINI_API_KEY`, and run `docker compose up --build` again.
The screen says which speech service is in use, and says "key not set" when there is none.
The key stays on the server and is never sent to the browser.

All settings are optional and listed in `.env.example`:

| Variable | Meaning | Default |
|---|---|---|
| `GEMINI_API_KEY` | Gemini speech to text | none: browser speech |
| `STT_MODEL` | Transcription model | `gemini-3.5-transcribe` |
| `GEMINI_BASE_URL` | API address | Google's `v1beta` |
| `VOICE_DAILY_LIMIT` | Clips transcribed per day | 600 |
| `VOICE_MINUTE_LIMIT` | Clips transcribed per minute | 60 |
| `PORT` | Port for `python server.py` | 8080 |

## Privacy

- Answers are stored in the browser on that device. There is no database.
- The server keeps no audio and logs no transcripts, only method, path and status.
- Speech goes to a third party to be turned into text: Google Gemini with a key, otherwise your browser's
  speech provider. Wispr Flow and device dictation use their own services.
- Long numbers, phone numbers, PAN and email addresses are hidden before an answer is saved. This cannot
  take back audio already sent, and it does not hide names.
- Silence is not uploaded: a clip is sent only when speech was detected.
- In Wispr Flow or keyboard mode the app only measures how loud the microphone is. It records and sends nothing.
- Auto advance is a convenience for the person answering. It is not consent for anything.

## What the register flags

- A Schedule H1 register reported as kept under three years. The Drugs and Cosmetics Rules, rule 65
  (inserted by [G.S.R. 588(E) of 30 August 2013](https://cdsco.gov.in/opencms/opencms/en/Acts-and-rules/Drugs-Rules/)),
  say these records are maintained for three years.
- Prescriptions on WhatsApp, outside labs, outside storage, TPA or insurer sharing: confirm who holds copies.
- A number or ID that was spoken and hidden, an unclear yes or no, skipped and unsure answers.

## Limits

- 16 starter questions across five departments with a few follow ups. It does not map everything a hospital holds.
- The register records what staff say. It cannot tell whether an answer is true.
- Questions and spoken lines in Gujarati, Hindi, Marathi and Kannada were drafted with AI. Any language
  marked "wording not reviewed" on the start screen has not been checked by a person who reads it.
- Not built: Excel export, import and export of saved interviews, vendor assignment.
- Free speech services and quotas can change. Typing always works.

## Checks

```sh
node --test checks.mjs
```

Node 20 or newer and Python 3. The checks cover the question paths, natural yes and no phrases, commands,
number hiding, register flags, and the server with and without a key against a stand-in speech service.
A GitHub workflow runs them and also starts the app with `docker compose up` on a clean machine.

## Files

| File | What it does |
|---|---|
| `server.py` | Serves the app and sends audio clips to the speech service |
| `site/app.mjs` | The interview loop and screens |
| `site/ears.mjs` | Listening: record and transcribe, or browser recognition |
| `site/mouth.mjs` | Speaking the questions |
| `site/voice.mjs` | What an utterance means: yes or no, commands, periods, hospital words |
| `site/model.mjs` | Saved interviews, number hiding, register flags, CSV |
| `site/pack.mjs` | The questions and spoken lines in five languages |
| `tools/make_audio.py` | Records the spoken lines once with Gemini |

Built during the hackathon with AI coding assistance.
