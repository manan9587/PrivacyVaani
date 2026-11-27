# Status and next steps

Updated Friday 27 November 2026, evening. We submit **Sunday 29 November by 9 pm** (changed from Saturday).

**Read this before starting anything, so no work is repeated.** How to run the app is in [README.md](README.md),
and what to say when testing is in [VOICE_TEST.md](VOICE_TEST.md).

## Done. Please do not redo

| Area | What exists |
|---|---|
| Interview | Asks aloud, listens, shows what it understood, moves on after 3 seconds; "no" reopens an answer |
| Questions | 16 starters with follow ups across 5 departments, in English, Gujarati, Hindi, Marathi and Kannada |
| Speech | Gemini when a key is set; the browser's own speech otherwise, or if Gemini refuses; Wispr Flow or typing always |
| Recorded question audio | English and Kannada, complete |
| Register | Problems listed first: H1 retention under 3 years, WhatsApp and outside sharing, hidden numbers. CSV and print |
| Packaging | `docker compose up` with no key; a GitHub check starts it on a clean machine |
| Automated checks | 16 checks pass |
| Wispr Flow | A slow "no" used to arrive after the app had moved on. Fixed 27 November: it waits while someone talks |
| Editing and printing | Correcting an answer from the list returns to the list; Print says so if a window cannot print |
| Full runs | Typed text, and a recorded computer voice through the microphone path, both against a stand in speech service |
| Gemini key | Checked once: a Gujarati sentence spoken by Gemini was transcribed back exactly |
| Wording sheets and teammate brief | Written. Sent directly, not stored in this project |

## Not done or not tested

* Wispr Flow with a real voice works in English, including the slow "no" (checked 27 November). The app's own
  microphone has turned a real voice into text in Edge, but **a full interview that way is not yet confirmed**. No
  Indian language has been tested by a person.
* A preview window inside an editor blocks the microphone and printing: test in Edge or Chrome only.
* Gujarati, Hindi and Marathi wording is not reviewed, so their audio is not recorded yet.
* Kannada wording is not reviewed (audio exists).
* Live link, demo video and pitch deck.
* Starting it from a fresh GitHub download by a second person.

## Next steps

### Friday evening

| Done | # | Task | Who |
|---|---|---|---|
| [ ] | 1 | Full interview in Edge with the app's own microphone, English then Gujarati | Manan |
| [ ] | 2 | Confirm the newest GitHub check is green (Actions tab) | Manan |
| [ ] | 3 | Create a free Render account for the live link | Manan |

### Saturday

| Done | When | Task | Who |
|---|---|---|---|
| [ ] | By noon | Check the Hindi and Marathi wording sheets | Teammate |
| [ ] | By noon | Check the Gujarati wording sheet | Manan |
| [ ] | Afternoon | Record Gujarati, Hindi and Marathi audio; live link; fix what testing finds | Manan |
| [ ] | Afternoon | Voice test on laptop and phone; report problems | Teammate |
| [ ] | Evening | Download from GitHub into a new folder and start it | Teammate |
| [ ] | Evening | Deck draft and video script | Manan |
| [ ] | 9 pm | **Code freeze** | Both |

### Sunday

| Done | When | Task | Who |
|---|---|---|---|
| [ ] | 10 am to 2 pm | Record and edit the video, 3 minutes or less | Teammate |
| [ ] | 2 to 4 pm | Upload to YouTube; export the deck as PDF | Manan |
| [ ] | 4 to 7 pm | Safety check, make the repository public, fresh start, open every link | Manan |
| [ ] | By 9 pm | Submit. **No changes after this** | Manan |

## Working rules

* Code changes come from one place. Teammate reports problems and does not edit code.
* Report a problem as: device and browser, language, question number, what you said, what appeared, what went wrong.
* Never commit a key, real patient details, or files from any other project.
* The repository stays private until Sunday.
* **Only Manan clicks Submit.** After a verified submit nothing can be changed. A saved draft is submitted
  automatically at the deadline, so treat the form as live.
