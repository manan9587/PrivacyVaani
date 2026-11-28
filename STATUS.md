# Status and next steps

Updated Saturday 28 November 2026. **Code freeze Sunday 29 November 12 noon. Submit by 9 pm.**

**Read this before starting anything, so no work is repeated.** How to run the app is in [README.md](README.md),
and what to say when testing is in [VOICE_TEST.md](VOICE_TEST.md).

## Done. Please do not redo

| Area | What exists |
|---|---|
| Two question sheets | **Audit** (fixed values, finds answers that don't agree) and **Walk through** (open answers), in five languages |
| Interview | Asks aloud, listens, shows what it took, moves on; "no" reopens; long answers up to 60 seconds |
| After the interview | "Your answers" with Edit, then a final check: mismatches, action list, picture, record, CSV and print |
| Action list | Who (role), status, date and note on each finding; its own CSV; prints as a table |
| Microphone | The question is shown and spoken even if the browser has not yet answered the microphone request |
| Speech | Gemini when a key is set; the browser's own speech otherwise, or if Gemini refuses; Wispr Flow or typing always |
| Recorded question audio | English and Gujarati: all. Hindi: Audit, and Walk through for pharmacy and lab. Kannada: Walk through |
| Packaging | `docker compose up` with no key; a GitHub check starts it on a clean machine |
| Automated checks | 33 checks pass; whole interviews run in a browser with typed and stand in microphone answers |

## Not done or not tested

* The new version has **not been tried with a person's voice**.
* No recording yet for Marathi, Kannada Audit, or Hindi Walk through for records, billing and OPD (daily limit of the
  free voice service). The browser's own voice is used instead, where the device has one for that language.
* Kannada review sheet is back and applied. Its "wording not reviewed" label stays until it is confirmed that a
  person who reads Kannada checked it. In all four languages the Walk through WhatsApp question keeps the earlier
  wording, because the suggested ones asked two things; in Kannada the Audit WhatsApp question does too, because
  "do you send" would miss what comes in.
* Live link, demo video and pitch deck.
* Starting it from a fresh GitHub download by a second person.

## Next steps

### Saturday

| Done | When | Task | Who |
|---|---|---|---|
| [ ] | Morning | Voice test of both sheets in Edge | Manan |
| [x] | By noon | Wording sheets for Gujarati, Hindi and Marathi (first and extra) | Teammate |
| [ ] | By noon | 15 long answers written the way staff talk | Teammate and Manan |
| [ ] | Afternoon | Voice test on laptop and phone; report problems | Teammate |
| [ ] | Afternoon | Fix what testing finds; record audio; live link | Manan |
| [ ] | 6 pm | Keep the new version, or go back to the earlier one | Manan |
| [ ] | Evening | Download from GitHub into a new folder and start it | Teammate |
| [ ] | Evening | Deck draft and video script | Manan |

### Sunday

| Done | When | Task | Who |
|---|---|---|---|
| [ ] | 8 am to 12 | Last fixes. **Code freeze 12 noon** | Both |
| [ ] | 12 to 4 pm | Record and edit the video, 3 minutes or less | Teammate |
| [ ] | 4 to 5 pm | Upload to YouTube; export the deck as PDF | Manan |
| [ ] | 5 to 7 pm | Safety check, make the repository public, fresh start, open every link | Manan |
| [ ] | By 9 pm | Submit. **No changes after this** | Manan |

## Working rules

* Code changes come from one place. Teammate reports problems and does not edit code.
* Report a problem as: device and browser, sheet and language, question number, what you said, what appeared,
  what went wrong.
* Never commit a key, real patient details, or files from any other project.
* The repository stays private until Sunday.
* **Only Manan clicks Submit.** After a verified submit nothing can be changed. A saved draft is submitted
  automatically at the deadline, so treat the form as live.
