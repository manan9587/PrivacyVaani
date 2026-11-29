# PrivacyVaani

**Say where your hospital's patient records go.** A starting point for your ROPA and DPDP work.

Patient records travel: a prescription reaches the pharmacy, a phone, the hospital system and the insurer.
The staff who know where they go are busy, think in their own language and will not fill a long form.
This app **asks them aloud, one question at a time, and then checks what they said**: answers that don't agree,
an action list of what to look at and who will, a picture of where each record goes, and a draft record to download.
The questions are asked and answered in **English, Gujarati, Hindi, Marathi or Kannada**.

It is a discovery aid. It does not certify compliance with any law.

On the Audit sheet each finding can show **Why it matters**: a fixed note naming the section or rule of the Digital
Personal Data Protection Act, 2023 or Rules, 2025 (`site/guide.mjs`). It is not legal advice, and most of those duties
are due to apply from 13 May 2027.

## Start it

```sh
docker compose up --build
```

Open <http://localhost:8080> in Chrome or Edge. Use `localhost`, not an IP address: browsers allow the microphone
only on `localhost` or `https`. No account and **no key is needed**.

Without Docker (Python 3.10 or newer, no packages to install):

```sh
python server.py
```

On the first screen, **Click here to listen to instructions** reads out how to use the app, in the chosen language.
It plays only when pressed, and each word lights up as it is said. The final check also says what to do next.
The word times are in `site/timings.mjs`, made once with `tools/make_timings.py`.

## Question sheets

The questions for Audit and Walk through are already in the app, so there is **nothing to upload**.

| Sheet | Questions | At the end |
|---|---|---|
| **Audit** (selected first) | Short ones with a fixed value: yes or no, years, places, patient details | Finds answers that don't agree, an action list, a picture, the record |
| **Walk through** | Open ones, answered in your own words | An action list and the answers |
| **Your own questions** (optional) | [Five ready lists](#your-own-questions) to pick from, or a CSV file you bring | The answers only. Nothing is checked |

## Try it

**Only want to look?** On a first visit two filled samples are listed under **Saved interviews**: one **Audit**, one
**Walk through**, with made up answers. Press **Open answers**, then **I’m done, check my answers** to see the
findings, and for Audit the picture of where each record goes. **Delete** removes a sample for good.

1. Keep **English**, **Pharmacy** and **Audit**, choose **Microphone, hands free**, press **Start interview**.
2. Answer aloud. Question 1 asks which patient details are in the register: say *"name and the medicines"*.
   Question 2 asks where it is kept: talk as long as you like. *"See, we are very careful, it stays in the cupboard
   and a scan goes to the computer"* becomes **File or cupboard, Computer**.
3. At question 3 say it is **not** locked, and at question 4 that **only named people** can open it.
4. There are 16 or more questions. Answer them, or press **Finish and review** after question 4. Look through
   **Your answers**, then press **I’m done, check my answers**. The two answers that don't agree are shown
   together, with a picture of where each record goes.
5. In **Action list**, choose who will check an item and its status, then press **Download action list**.

Everything to say, for both sheets, and ways to try to break it: [VOICE_TEST.md](VOICE_TEST.md).

## While you answer

- The value the app took is shown. It moves on after a few seconds: three with Gemini, five with the browser's
  speech recognition, six with Wispr Flow or the keyboard.
- Say **no** (or "that is wrong") in that time to answer again; on a yes or no question say the right answer.
- If it cannot find the value (two different numbers of years, for example) it asks once more, then records
  **Unsure** and keeps your words. Nothing else is judged until you ask for the check.
- Say on its own: `skip`, `repeat`, `back`, `pause` or `finish`. You can end with `bas` or `that's all`: it is not
  kept as part of the answer, and without a key it also closes the answer at once. Gujarati, Hindi, Marathi and
  Kannada words for these are understood too.

Using Wispr Flow, device dictation or typing? Choose **Wispr Flow or keyboard**. The cursor stays in the answer
box, so dictation lands there. Wispr Flow gives a web page no signal when it starts, so the app also notices the
sound of talking and holds the countdown until the words arrive. This needs microphone permission on a laptop.

## Your own questions

Choose **Your own questions**, then **pick a ready list**. Nothing needs to be uploaded. Each list has 10 questions
in English, and picking it also picks its department.

| Ready list | File |
|---|---|
| Reception | [site/samples/reception.csv](site/samples/reception.csv) |
| Laboratory | [site/samples/laboratory.csv](site/samples/laboratory.csv) |
| Billing and insurance | [site/samples/billing-insurance.csv](site/samples/billing-insurance.csv) |
| Ward and nursing | [site/samples/ward-nursing.csv](site/samples/ward-nursing.csv) |
| Backups and logins | [site/samples/backups-logins.csv](site/samples/backups-logins.csv) |

**Or use your own file**: a CSV saved as UTF-8, with the columns `Type` (`open` or `yes/no`) and any of `English`,
`Gujarati`, `Hindi`, `Marathi`, `Kannada`. Up to 30 questions. The files above can be opened in Excel and changed;
save as **CSV UTF-8 (Comma delimited)**, because an `.xlsx` workbook is not read. A template can also be downloaded
on the screen. Your file is read in the browser and is not uploaded.

A language can be chosen only if every question has it **and** this browser lists a voice for it, because there are
no recordings for these lists: the browser's own voice reads the questions. Answers are recorded, can be edited and
downloaded. **Nothing is checked**: the findings belong to the app's own questions. On a yes or no question here,
only a plain yes, no or "not sure" is accepted, because the app cannot know what "it stays locked" means for a
question it has not seen.

## How speech works

| Job | With a Gemini key | Without a key |
|---|---|---|
| Hearing | The browser records (up to 60 seconds), the server sends the clip to `gemini-3.5-transcribe` | The browser's own speech recognition (Chrome or Edge), or typing |
| Speaking | Recorded clips in `site/audio/`, for every question in all five languages | The same clips |

If Gemini refuses a clip (a quota, for example) or cannot be reached, the app switches to the browser's own
recognition and carries on.

No AI model decides what an answer means. Words are turned into values by fixed lists in `site/voice.mjs` and
`site/pack.mjs`, and the check compares those values. So it does not make up an entry, but it can miss or misread
wording. That is why the value it took is shown, to be corrected, before and after the interview.

To use Gemini, copy `.env.example` to `.env`, set `GEMINI_API_KEY`, and run `docker compose up --build` again.
The first screen says how you can speak. Without a key, the server's start message says "key not set", and so
does `/api/status`.
The key stays on the server and is never sent to the browser.

All settings are optional and listed in `.env.example`:

| Variable | Meaning | Default |
|---|---|---|
| `GEMINI_API_KEY` | Gemini speech to text | none: browser speech |
| `STT_MODEL` | Transcription model | `gemini-3.5-transcribe` |
| `GEMINI_BASE_URL` | API address | Google's `v1beta` |
| `VOICE_DAILY_LIMIT` | Clips transcribed per day | 100 |
| `VOICE_MINUTE_LIMIT` | Clips transcribed per minute | 10 |
| `PORT` | Port for `python server.py` | 8080 |

## What the final check says

**Answers that don't agree** (Audit only), each with **Change** and **Both are right**:

- only named people can open it, yet it is not locked, or goes on WhatsApp;
- nobody outside gets it, yet it is kept in the cloud or outside;
- kept for a number of years but never destroyed, or kept permanently and also destroyed.

**Action list**: one row for each pair still to check, for each thing to look at (going outside with or without a
written agreement, phones, not locked, access not limited to named people, ID numbers, cloud or outside holders,
never destroyed, kept permanently, backups, a hidden number, a Schedule H1 register kept under three years), and
for each record with unknown answers. The three year H1 row states its rule: the Drugs and Cosmetics Rules,
rule 65 (inserted by
[G.S.R. 588(E) of 30 August 2013](https://cdsco.gov.in/opencms/opencms/en/Acts-and-rules/Drugs-Rules/)), says these
records are maintained for three years.

On each row you can choose **Who** (a role, never a name), **Status** (Open, Checking, Resolved), a date and a note.
The department's own lead is shown as **suggested** until you choose: the app assigns nobody. The status is what you
set, and the app does not verify it. If an answer behind a row is changed, the row goes back to Open. The list
downloads as its own CSV and prints as a table.

It is a first check, not a complete one.

## Privacy

- Answers are stored in the browser on that device. There is no database.
- The server keeps no audio and logs no transcripts, only method, path and status.
- Speech goes to a third party to be turned into text: Google Gemini with a key, otherwise your browser's
  speech provider. Wispr Flow and device dictation use their own services.
- Long numbers, phone numbers, PAN and email addresses are hidden before an answer or an action note is saved.
  This cannot take back audio already sent, and it does not hide names.
- Silence is not uploaded: a clip is sent only when speech was detected.
- In Wispr Flow or keyboard mode the app only measures how loud the microphone is. It records and sends nothing.
- Auto advance is a convenience for the person answering. It is not consent for anything.

## Limits

- Nine kinds of record across five departments. It does not map everything a hospital holds.
- The record shows what staff say. It cannot tell whether an answer is true.
- Answering is by voice. Choosing the language, reviewing and the final check use clicks. While paused nothing
  is heard, so Resume is a click.
- A bare "no" said late, between two yes or no questions, is taken as the answer to the second one.
- The action list is a note to yourselves. It sends no reminders and has no sign in, so anyone using that browser
  can change it.
- Questions and spoken lines in Gujarati, Hindi, Marathi and Kannada were drafted with AI and then revised from
  review sheets. Wording, and the words the app understands, may still need correcting.
- Free speech services and quotas can change. Typing and tapping always work.

## Checks

```sh
node --test checks.mjs
```

Node 20 or newer and Python 3. The checks cover both sheets, long and rambling answers, wording that could be read
two ways, every button and choice said back in all five languages, every mismatch, the action list, number hiding,
and the server with and without a key against a stand-in speech service. A GitHub workflow runs them and also starts
the app with `docker compose up` on a clean machine.

## Files

| File | What it does |
|---|---|
| `server.py` | Serves the app and sends audio clips to the speech service |
| `site/app.mjs` | The interview loop and screens |
| `site/ears.mjs` | Listening: record and transcribe, or browser recognition |
| `site/mouth.mjs` | Speaking the questions |
| `site/voice.mjs` | Turns an utterance into a value: yes or no, years, places, commands |
| `site/model.mjs` | Saved interviews, number hiding, the answers list |
| `site/check.mjs` | The final check, action list, record table, picture data and CSV |
| `site/map.mjs` | Draws where each record goes |
| `site/example.mjs` | The two filled samples listed on a first visit, made up |
| `site/pack.mjs`, `site/walk.mjs` | The two question sheets in five languages |
| `site/words.mjs` | Wording and words from the Gujarati, Hindi, Marathi and Kannada review sheets |
| `tools/make_audio.py` | Records the spoken lines once with Gemini |

Built with AI coding assistance.
