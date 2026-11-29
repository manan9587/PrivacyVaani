import {
  answerLabels, departments, languages, listenLabels, options, sheets, spokenLines, stopLabels, voiceHelp,
  wrongWords
} from './pack.mjs';
import {
  draftScope, draftTitle, newInterview, optionLabel, periodText, progressOf, questionsFor, readInterviews,
  recordAnswer, redactIdentifiers, registerFor, removeInterview, saveInterview, sheetOf, storageKey
} from './model.mjs';
import {
  clean, commandIn, hasDone, interpret, isBare, pickedValues, replaces, startsWithNo, stripDone, yearsValue, ynDetail
} from './voice.mjs';
import {
  actionsFor, checkInterview, createActionCsv, createCsv, mapFrom, recordTable, roleLabel, ROLES, setAction,
  STATUSES, TABLE_COLUMNS, today
} from './check.mjs';
import { drawMap } from './map.mjs';
import { browserCanListen, createEars, openVoiceWatch } from './ears.mjs';
import { guideHeader } from './guide.mjs';
import { createMouth } from './mouth.mjs';
import { OWN_LIMITS, ownTemplate, readSheet, SAMPLE_LISTS, whyOff } from './own.mjs';
import { timings } from './timings.mjs';
import { addExamplesOnce } from './example.mjs';

const byId = id => document.getElementById(id);
const setup = byId('setup');
const interviewView = byId('interview');
const registerView = byId('register');
const checkView = byId('check');
const setupForm = byId('setup-form');
const answerForm = byId('answer-form');
const answerInput = byId('answer-input');
const questionText = byId('question-text');
const choices = byId('answer-choices');
const chips = byId('chips');
const countdown = byId('countdown');
const voiceState = byId('voice-state');
const voiceNote = byId('voice-note');
const autoAdvance = byId('auto-advance');
const pauseButton = byId('pause-button');
const deleteDialog = byId('delete-dialog');

const CONFIRM_MS = 3000;
const BROWSER_CONFIRM_MS = 5000; // the browser's own recogniser reports speech later than a loudness meter does
const WAIT_FOR_SPEECH_MS = 12000;
const TYPED_CONFIRM_MS = 6000; // Wispr Flow delivers words only after you stop, so allow longer
const QUIET_AFTER_TALK_MS = 5000;  // after talking stops, time for Wispr Flow to deliver the words
const LONGEST_HOLD_MS = 20000;     // a noisy room must not hold the interview for ever
const LATE_NO_MS = 15000;          // a "no" this soon after moving on means the answer just saved
const YEAR_CHOICES = ['1', '2', '3', '5', '10', 'permanent'];
// Follow-ups appear only after some answers, so the count is of main questions and says so.
const countText = (handled, starters, sheet) => sheet === 'own' ? `${handled} of ${starters} questions answered`
  : `${handled} of ${starters} main questions answered, plus follow ups`;
const STATE_TEXT = {
  speaking: 'Asking…',
  listening: 'Listening. Speak now.',
  hearing: 'Hearing you…',
  working: 'Writing it down…',
  confirm: 'Moving on shortly. If it is wrong, say “{wrong}”.',
  holding: 'Waiting for your words…',
  permission: 'Waiting for the microphone. Press Allow, or choose Wispr Flow / keyboard.',
  typing: 'Taking your words. It moves on after a pause.',
  review: 'Check the answer, then press Save.',
  ready: 'Speak with Wispr Flow into the box, or type.',
  paused: 'Paused. Nothing is being heard.',
  idle: ''
};

const ears = createEars();
const mouth = createMouth();
const listenButton = byId('listen-button');
const listenText = byId('listen-text');
let guiding = 0; // which playing of the instructions is current
let lit;         // the word of the instructions being said now

let interview;
let current;
let choice = '';          // the value shown: 'yes', a number of years, or a list of items
let tapped = false;       // the value was tapped, so typed words are detail
let pending = null;       // the answer waiting in the correction window
let deletionTarget;
let storageProblem = '';
let speechService = 'none'; // 'server', 'browser' or 'none'
let detected = false;     // until then the page says it is checking which service there is
let micOpen = false;
let micRequest;           // set while the browser has not yet answered the microphone request
let inputMode = 'mic';
let paused = false;
let turn = 0;             // work started in an earlier turn is ignored
let misses = 0;
let silences = 0;
let additions = 0;
let typeTimer;
let confirmTimer;
let waiting = null;       // the shown answer, while more words are being added to the box
let holdCountdown;        // set only while a typed or Wispr Flow answer is counting down
let voiceWatch;           // notices talking while Wispr Flow does the listening
let watchRequest = 0;
let movedOnAt = 0;
let editing = false;      // 'register' or 'check' while one answer is being corrected from that screen
let actionRows = [];      // the rows of the action list now on screen

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, handler, style = 'secondary') {
  const control = element('button', label, 'button ' + style);
  control.type = 'button';
  control.addEventListener('click', handler);
  return control;
}

let announceTimer;
function announce(message) {
  clearTimeout(announceTimer);
  byId('global-status').textContent = message;
  byId('global-status').hidden = !message;
  // It floats over the page, so it goes by itself. A failure to save stays until it is closed.
  if (message && message !== storageProblem) announceTimer = setTimeout(() => announce(''), 9000);
}

// For someone who has never seen the app, the one thing to do now is ringed. On the first screen the ring
// moves down as each choice is made.
const SETUP_ORDER = ['.language-field', '#listen-button', '.department-field', '.sheet-field', '.mode-field', '.start'];
let reached = 0; // how far down the first screen the person has got
let ownSheet = null; // your own question file, once read: {name, questions, languages}

function nextThing() {
  if (!setup.hidden) {
    if (instructionsPlaying()) return null;
    // With your own questions the next thing, once past the sheet, is the file until one has been read.
    const needsFile = !ownSheet && setupForm.querySelector('input[name=sheet]:checked')?.value === 'own';
    if (needsFile && reached > SETUP_ORDER.indexOf('.sheet-field')) return byId('own-panel');
    return setup.querySelector(SETUP_ORDER[reached]);
  }
  if (!interviewView.hidden) {
    const state = voiceState.dataset.state;
    if (state === 'review') return byId('save-answer');
    if (state === 'paused') return pauseButton;
    return inputMode === 'type' && (state === 'ready' || state === 'typing') ? answerInput : null;
  }
  if (!registerView.hidden) return byId('check-button');
  return checkView.querySelector('.mismatch:not(.confirmed)') ?? byId('export-button');
}

function showNext({ follow = false } = {}) {
  const target = nextThing();
  for (const old of document.querySelectorAll('.next')) if (old !== target) old.classList.remove('next');
  target?.classList.add('next');
  // Bring it into view if it is below the screen; never pull the page back up.
  if (follow && target && target.getBoundingClientRect().bottom > innerHeight) {
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function reachedPast(part) {
  const after = SETUP_ORDER.indexOf(part) + 1;
  if (after <= reached) return;
  reached = after;
  showNext({ follow: true });
}

function moveTo(view, heading) {
  for (const section of [setup, interviewView, registerView, checkView]) section.hidden = section !== view;
  showNext();
  window.scrollTo(0, 0);
  heading?.focus({ preventScroll: true });
}

function showSaveStatus() {
  for (const id of ['interview-save', 'register-save', 'check-save']) {
    const badge = byId(id);
    badge.textContent = storageProblem ? 'Local save failed' : 'Saved in this browser';
    badge.classList.toggle('warning', !!storageProblem);
  }
}

function persist() {
  try {
    saveInterview(interview);
    storageProblem = '';
  } catch (error) {
    storageProblem = error.message.startsWith('This interview changed') ? error.message :
      'This browser could not save progress. Keep this tab open and download the register before leaving.';
    announce(storageProblem);
  }
  showSaveStatus();
}

// ---- which speech service ----

async function detectSpeech() {
  let server = false;
  try {
    const reply = await fetch('api/status');
    if (reply.ok) server = (await reply.json()).stt;
  } catch { /* a static host has no API: the browser's own speech is used */ }
  speechService = server ? 'server' : browserCanListen() ? 'browser' : 'none';

  const badge = byId('speech-badge');
  badge.textContent = server ? 'Speech service: Google Gemini' :
    speechService === 'browser' ? 'Speak using this browser, or with Wispr Flow if you have it.'
      : 'This browser cannot listen. Use Wispr Flow if you have it, or type.';
  detected = true;
  if (speechService === 'none') chooseMode('type');
  showNotice();
  byId('mode-mic-setup').disabled = speechService === 'none';
}

// What happens to speech depends on how the person answers, so only that way is described.
function showNotice() {
  if (!detected) return;
  const way = inputMode === 'type'
    ? 'Start Wispr Flow after each question, speak, then stop it, or just type. Wispr Flow handles your speech ' +
      'under its own terms. This app records no sound here; it only listens for talking, so that it can wait.'
    : 'Speak after each question. Your speech ' + (speechService === 'server'
      ? 'is sent to Google Gemini to be turned into text.'
      : 'may be sent to your browser’s speech provider.') + ' This app keeps no audio.';
  byId('voice-notice').textContent = way + ' Your written answers are saved in this browser.';
}

function chooseMode(mode) {
  inputMode = mode;
  byId('mode-mic-setup').checked = mode === 'mic';
  byId('mode-type-setup').checked = mode === 'type';
  byId('mode-mic').setAttribute('aria-pressed', String(mode === 'mic'));
  byId('mode-type').setAttribute('aria-pressed', String(mode === 'type'));
  showNext(); // with Wispr Flow the answer box is the place to be
  showNotice();
}

// Resolves true once the microphone is open. A browser may never answer (a request nobody sees), so no question
// waits for this before it is shown and spoken: only listening does.
function openMic() {
  if (micOpen) return Promise.resolve(true);
  if (micRequest) return micRequest;
  const request = ears.prepare(speechService).then(open => {
    if (request !== micRequest) return false; // closed while the browser was still asking
    micRequest = undefined;
    micOpen = open;
    return open;
  }, error => {
    if (request !== micRequest) return false;
    micRequest = undefined;
    chooseMode('type');
    announce(error.name === 'NotAllowedError'
      ? 'The browser is blocking the microphone, so the app went back to Wispr Flow / keyboard. To fix it, click the ' +
        'icon left of the web address, set Microphone to Allow, and reload the page.'
      : (error.message || 'The microphone could not be opened.') + ' Use Wispr Flow or type.');
    return false;
  });
  micRequest = request;
  return request;
}

function closeMic() {
  ears.release();
  micRequest = undefined;
  micOpen = false;
  closeWatch();
}

// Wispr Flow gives a web page no signal when it starts, so the app listens for the sound of talking.
// Not on phones: their keyboard dictation needs the microphone to itself.
async function openWatch() {
  if (watchRequest || window.matchMedia('(pointer: coarse)').matches) return;
  const request = watchRequest = Date.now();
  try {
    const opened = await openVoiceWatch();
    if (request !== watchRequest) return opened.close();
    voiceWatch = opened;
    if (holdCountdown) voiceWatch.start(() => holdCountdown?.());
  } catch {
    announce('Without the microphone the app cannot tell when you are talking. Press Pause if you need more time.');
  }
}

function closeWatch() {
  voiceWatch?.close();
  voiceWatch = undefined;
  watchRequest = 0;
}

// ---- small screen helpers ----

function setState(name) {
  // The word to say is shown in the language being listened for.
  voiceState.textContent = STATE_TEXT[name].replace('{wrong}', () => wrongWords[interview.language]);
  voiceState.dataset.state = name;
  showNext();
}

function focusBox() {
  // On a phone, focusing the box opens the keyboard over the question, so only do it in keyboard mode.
  if (inputMode === 'type' || !window.matchMedia('(pointer: coarse)').matches) {
    answerInput.focus({ preventScroll: true });
  }
}

function startCountdown(milliseconds) {
  countdown.firstElementChild.style.animationDuration = milliseconds + 'ms';
  countdown.classList.remove('run');
  void countdown.offsetWidth; // restart the animation
  countdown.classList.add('run');
}

function stopCountdown() {
  countdown.classList.remove('run');
}

// Stop everything in progress: voice out, listening, timers.
function halt() {
  turn++;
  clearTimeout(typeTimer);
  clearTimeout(confirmTimer);
  holdCountdown = undefined;
  voiceWatch?.stop();
  ears.cancel();
  mouth.stop();
  stopCountdown();
  endInstructions();
}

// ---- spoken instructions on the first screen: only when asked for ----

const chosenLanguage = () => setupForm.querySelector('input[name=language]:checked')?.value || 'en';

function showListen(playing) {
  const language = chosenLanguage();
  listenButton.textContent = playing ? '■ ' + stopLabels[language] : '▶ ' + listenLabels[language];
  listenButton.lang = language;
  listenButton.setAttribute('aria-pressed', String(playing));
  showNext();
}

const instructionsPlaying = () => listenButton.getAttribute('aria-pressed') === 'true';

// The instructions on screen, one element a word, so that each can be lit as it is said.
function showWords(text) {
  const words = text.split(/\s+/).map(word => element('span', word));
  listenText.replaceChildren(...words.flatMap(word => [word, ' ']));
  return words;
}

function light(word) {
  if (word === lit) return;
  lit?.classList.remove('now');
  lit = word;
  if (!word) return;
  word.classList.add('now');
  const box = word.getBoundingClientRect();
  if (box.bottom > innerHeight || box.top < 0) word.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// The sound itself is stopped by whoever calls this.
function endInstructions() {
  light(undefined);
  if (!instructionsPlaying()) return;
  guiding++;
  showListen(false);
}

async function playInstructions() {
  if (instructionsPlaying()) {
    mouth.stop();
    return endInstructions();
  }
  mouth.unlock();
  announce('');
  const language = chosenLanguage();
  const text = spokenLines(language).welcome;
  const words = showWords(text); // also on screen, in case sound is off
  listenText.lang = language;
  listenText.hidden = false;
  showListen(true);
  const mine = ++guiding;
  // The times fit only the wording they were made from.
  const starts = timings[language]?.text === text ? timings[language].starts : [];
  const onTime = now => mine === guiding && light(words[starts.findLastIndex(start => start <= now)]);
  const played = await mouth.say([{ key: 'welcome', text, lang: language, onTime }]);
  if (mine !== guiding) return;
  light(undefined);
  showListen(false);
  showNext({ follow: true });
  if (!played) {
    announce('This device could not speak ' + languages[language].english + '. Read the instructions on the screen.');
  }
}

// The value the app took from the answer, shown so that a wrong one can be seen at once.
function showChips(answer) {
  chips.replaceChildren();
  if (!answer || !current) return;
  const language = interview.language;
  const add = (text, kind) => chips.append(element('span', text, 'chip' + (kind ? ' ' + kind : '')));
  if (answer.status === 'unsure') add(answerLabels[language][2], 'warn');
  else if (current.type === 'yes-no') add(answerLabels[language][answer.choice === 'yes' ? 0 : 1], 'main');
  else if (current.type === 'years') add(periodText(answer.value, language), 'main');
  else if (current.type === 'pick') for (const id of answer.value) add(optionLabel(current, id, language), 'main');
  else { // an open answer: show the places heard in it
    for (const id of pickedValues(answer.text, options.places)) {
      add(options.places.find(item => item.id === id).label[language]);
    }
  }
  if (redactIdentifiers(answer.text) !== answer.text) add('Number hidden', 'warn');
}

// ---- saved interviews ----

function updateSaved() {
  const list = byId('saved-list');
  list.replaceChildren();
  let entries = [];
  try {
    entries = readInterviews();
  } catch {
    announce('Saved interviews could not be opened in this browser.');
  }
  byId('saved').hidden = entries.length === 0;
  for (const session of entries) {
    const row = element('div', '', 'saved-row');
    const identity = element('div');
    identity.append(element('strong', session.hospital + ' · ' + session.respondent));
    const { starters, handled, pending: open } = progressOf(session);
    const hasDraft = Boolean(session.drafts[session.current]);
    const status = hasDraft ? 'Unfinished answer saved' :
      open ? countText(handled, starters, sheetOf(session)) : 'Ready for review';
    identity.append(element('span', [
      departments[session.department], sheets[sheetOf(session)].name, languages[session.language].english, status
    ].join(' · '), 'saved-detail'));
    const actions = element('div', '', 'saved-actions');
    actions.append(button(open || hasDraft ? 'Resume' : 'Open answers', () => openSession(session.id)));
    const deleteButton = button('Delete', () => promptDelete(session), 'quiet');
    deleteButton.setAttribute('aria-label', 'Delete interview for ' + session.respondent);
    actions.append(deleteButton);
    row.append(identity, actions);
    list.append(row);
  }
}

function showHome() {
  const leaving = interview; // nothing to say if already on the home screen
  halt();
  closeMic();
  interview = undefined;
  current = undefined;
  pending = null;
  editing = false;
  listenText.hidden = true;
  reached = 0;
  updateSaved();
  moveTo(setup, byId('setup-title'));
  announce(storageProblem || (leaving ? 'Saved. To carry on with it, look under Saved interviews, below.' : ''));
}

function openSession(id) {
  mouth.unlock();
  try {
    interview = readInterviews().find(session => session.id === id);
  } catch {
    announce('Saved interviews could not be opened in this browser.');
    return;
  }
  if (!interview) {
    updateSaved();
    announce('This interview is no longer in the saved list.');
    return;
  }
  if (!progressOf(interview).pending && !interview.drafts[interview.current]) {
    if (interview.mode === 'check') showCheck();
    else showRegister();
    return;
  }
  const path = questionsFor(interview);
  showQuestion(path.find(question => question.id === interview.current) ||
    path.find(question => !interview.answers[question.id]));
}

function promptDelete(session) {
  deletionTarget = session;
  byId('delete-description').textContent =
    session.hospital + ' · ' + session.respondent + '. Its saved answers will be removed from this browser.';
  deleteDialog.returnValue = '';
  deleteDialog.showModal();
}

// ---- the interview loop: ask, listen, show, move on ----

const noChoice = question => question.type === 'pick' ? [] : '';
const valueOf = answer => answer.status === 'unsure' ? 'unsure' : answer.choice || (answer.value ?? '');

function choiceOf(question, answer) {
  return answer && answer.status !== 'skipped' ? valueOf(answer) : noChoice(question);
}

// The buttons under a question: the same fixed values that speech is reduced to. Open answers have none.
function buildChoices(question) {
  const language = interview.language;
  const labels = answerLabels[language];
  const list = question.type === 'yes-no' ? ['yes', 'no', 'unsure'].map((value, index) => [value, labels[index]])
    : question.type === 'years' ? YEAR_CHOICES.map(value =>
      [value, periodText(value === 'permanent' ? value : Number(value), language)])
      : question.type === 'pick' ? options[question.options].map(item => [item.id, item.label[language]]) : [];
  choices.hidden = !list.length;
  choices.replaceChildren(...list.map(([value, label]) => {
    const control = button(label, () => changeChoice(value));
    control.dataset.choice = value;
    control.lang = language;
    return control;
  }));
}

async function showQuestion(question, { intro = false } = {}) {
  halt();
  current = question;
  pending = null;
  waiting = null;
  paused = false;
  tapped = false;
  misses = silences = additions = 0;
  interview.mode = 'interview';
  interview.current = question.id;
  const path = questionsFor(interview);
  const { handled, starters } = progressOf(interview);
  const locale = interview.language;
  const labels = answerLabels[locale];

  byId('interview-dept').textContent = departments[interview.department] + ' · ' + interview.hospital;
  byId('progress-text').textContent = countText(handled, starters, sheetOf(interview));
  byId('progress').max = starters;
  byId('progress').value = handled;
  byId('question-tag').textContent = question.parent ? question.record + ' · Follow-up' : question.record;
  byId('question-id').textContent = question.field;
  questionText.dataset.id = question.id;
  questionText.textContent = question.prompts[locale];
  questionText.lang = locale;
  byId('question-english').textContent = locale === 'en' ? '' : question.prompts.en || '';
  byId('opening-line').textContent = languages[locale].intro;
  byId('opening-line').lang = locale;
  byId('opening-line').hidden = !intro;
  byId('previous-button').disabled = path[0].id === question.id;
  byId('unknown-button').hidden = question.type === 'yes-no';
  byId('unknown-button').textContent = labels[2];
  byId('skip-button').textContent = labels[3];
  byId('command-help').textContent = voiceHelp[locale];
  byId('command-help').lang = locale;
  pauseButton.textContent = 'Pause';
  voiceNote.textContent = '';

  const draft = interview.drafts[question.id];
  const saved = interview.answers[question.id];
  choice = draft?.choice ?? choiceOf(question, saved);
  answerInput.value = draft?.text ?? saved?.text ?? '';
  answerInput.lang = locale;
  byId('answer-note').textContent = 'Leave out patient names, ID numbers and phone numbers.';
  buildChoices(question);
  showChips(null);
  updateAnswerControls();
  persist();
  moveTo(interviewView);
  focusBox();
  // Selected, so that dictating again replaces an earlier answer instead of adding to it.
  if (inputMode === 'type' && answerInput.value) answerInput.select();

  // Neither is awaited: the question is asked whether or not the microphone has been allowed yet.
  if (inputMode === 'type') openWatch();
  else openMic();
  ask({ intro });
}

async function say(keys) {
  const locale = interview.language;
  // Uploaded questions have no recordings: their wording is added here and the browser's voice reads it.
  const lines = { ...spokenLines(locale),
    ...Object.fromEntries(sheetOf(interview) === 'own' ? questionsFor(interview).map(q => [q.line, q.prompts[locale]]) : []) };
  const played = await mouth.say(keys.map(key => ({ key, text: lines[key], lang: locale })));
  return played;
}

async function ask({ intro = false } = {}) {
  halt();
  const mine = turn;
  setState('speaking');
  const played = await say(intro ? ['intro', current.line] : [current.line]);
  if (mine !== turn) return;
  if (!played) {
    voiceNote.textContent = 'This device could not speak ' + languages[interview.language].english +
      '. Read the question above.';
  }
  listen();
}

async function retry(key) {
  halt();
  const mine = turn;
  setState('speaking');
  voiceNote.textContent = spokenLines(interview.language)[key]; // also on screen, in case sound is off
  await say([key]);
  if (mine === turn) listen();
}

async function listen() {
  if (!current) return;
  if (paused) return setState('paused');
  const mine = turn;
  if (inputMode === 'mic' && micRequest) {
    setState('permission');
    await micRequest;
    if (mine !== turn) return;
  }
  if (inputMode !== 'mic' || !micOpen) {
    setState('ready');
    focusBox();
    return;
  }
  mouth.beep();
  setState('listening');
  const result = await ears.listen({
    locale: languages[interview.language].locale,
    maxWait: WAIT_FOR_SPEECH_MS,
    onSpeech: () => mine === turn && setState('hearing'),
    onWorking: words => mine === turn && showHeard(words)
  });
  if (mine !== turn || result.cancelled) return;
  if (result.error) return micFailed(result.error, listen);
  if (!result.text) {
    // Nothing heard: ask for it again, then read the question again, then wait. Silence never skips a question.
    if (++silences >= 3) return pause();
    if (silences > 1) return ask();
    retry('again');
    voiceNote.textContent = 'I did not hear you. Speak after the beep.';
    return;
  }
  silences = 0;
  hear(result.text);
}

// With the browser's recogniser the words arrive as they are spoken: show them, so it is plain what was heard.
function showHeard(words) {
  setState('working');
  if (words) voiceNote.textContent = 'Heard: ' + redactIdentifiers(words);
}

// The speech service refused or could not be reached. Try the browser's own recognition before giving up.
async function micFailed(message, resume) {
  halt();
  closeMic();
  if (speechService === 'server' && browserCanListen()) {
    speechService = 'browser';
    byId('speech-badge').textContent = 'Gemini unavailable. Using this browser’s speech recognition.';
    showNotice();
    announce('Gemini speech is not available just now, so this browser’s speech recognition is used.');
    const mine = turn;
    if (await openMic() && mine === turn) {
      voiceNote.textContent = 'Please say that again.';
      resume();
    } else if (mine === turn) {
      setState('ready');
      focusBox();
    }
    return;
  }
  chooseMode('type');
  announce(message + ' Use Wispr Flow or type instead.');
  setState('ready');
  focusBox();
}

const skipped = () => ({ status: 'skipped', choice: '', text: '' });

function answerFrom(status, chosen, text, value) {
  return status === 'unsure' || chosen === 'unsure'
    ? { status: 'unsure', choice: '', text }
    : { status, choice: chosen, value, text };
}

const retryKey = question => question.type === 'yes-no' ? 'pick'
  : question.type === 'years' ? 'say-number' : 'say-' + question.options;

// What was said (by voice, or typed into the box) in answer to the current question.
function hear(text, fromBox = false) {
  halt();
  // A bare "no", or "that is wrong", is a correction, often one that arrived late.
  // A plain "no" to a yes or no question is its answer.
  const bare = clean(stripDone(text));
  if (isBare(bare, 'reject') && (current.type !== 'yes-no' || !isBare(bare, 'no'))) return rejected();
  const result = interpret(current, text);
  if (fromBox && result.kind !== 'answer' && result.kind !== 'unsure') {
    answerInput.value = '';
    delete interview.drafts[current.id]; // a spoken command is not an unfinished answer
  }
  switch (result.kind) {
    case 'empty': return listen();
    case 'save': return pending || fromControls() ? commit() : listen();
    case 'skip': return commit(skipped());
    case 'repeat': return ask();
    case 'back': return previous();
    case 'pause': return pause();
    case 'finish': return showRegister({ spoken: true });
    case 'notUnderstood':
      // Ask the same question once more; after that record that it is not known, keeping the words.
      if (++misses >= 2) return propose(answerFrom('unsure', '', result.text));
      return retry(retryKey(current));
    case 'unsure':
      return propose(answerFrom('unsure', '', result.text));
    default:
      return propose(answerFrom('answered', result.choice, result.text, result.value));
  }
}

// Show what was understood and give a short window to correct it. Silence means it is right.
function propose(answer) {
  pending = answer;
  tapped = false;
  movedOnAt = 0; // from now on a "no" is about this answer, not the one before
  choice = valueOf(answer);
  answerInput.value = redactIdentifiers(answer.text);
  interview.drafts[current.id] = { text: answerInput.value, choice };
  persist();
  updateAnswerControls();
  showChips(answer);
  confirmAnswer();
}

async function confirmAnswer() {
  clearTimeout(confirmTimer);
  if (paused) return setState('paused'); // a tapped value waits for Resume or Save
  if (!autoAdvance.checked) return setState('review');
  const mine = turn;
  if (inputMode !== 'mic' || !micOpen) return typedCountdown();
  setState('confirm');
  const wait = speechService === 'browser' ? BROWSER_CONFIRM_MS : CONFIRM_MS;
  startCountdown(wait);
  const result = await ears.listen({
    locale: languages[interview.language].locale,
    maxWait: wait,
    onSpeech: () => {
      if (mine !== turn) return;
      stopCountdown();
      setState('hearing');
    },
    onWorking: words => mine === turn && showHeard(words)
  });
  if (mine !== turn || result.cancelled) return;
  if (result.error) return micFailed(result.error, confirmAnswer);
  if (!result.text) return commit();
  correct(result.text);
}

// The same window for Wispr Flow and the keyboard. It waits while someone is talking or pressing keys.
function typedCountdown() {
  const mine = turn;
  let heldSince;
  const count = () => {
    clearTimeout(confirmTimer);
    setState('confirm');
    startCountdown(TYPED_CONFIRM_MS);
    confirmTimer = setTimeout(() => mine === turn && commit(), TYPED_CONFIRM_MS);
  };
  holdCountdown = () => {
    if (mine !== turn) return;
    heldSince ??= Date.now();
    if (Date.now() - heldSince > LONGEST_HOLD_MS) {
      holdCountdown = undefined;
      voiceWatch?.stop();
      return count();
    }
    clearTimeout(confirmTimer);
    stopCountdown();
    setState('holding');
    confirmTimer = setTimeout(count, QUIET_AFTER_TALK_MS);
  };
  count();
  voiceWatch?.start(() => holdCountdown?.());
}

// "no" with nothing waiting to be confirmed.
function rejected() {
  answerInput.value = '';
  delete interview.drafts[current.id];
  if (Date.now() - movedOnAt > LATE_NO_MS) return redo();
  movedOnAt = 0; // only one step back for each answer saved
  previous();
  voiceNote.textContent = 'Going back. Say the new answer.';
}

// Something was said during the correction window.
function correct(text) {
  halt();
  const said = clean(stripDone(text));
  if (!said || isBare(said, 'filler')) return confirmAnswer();
  if (isBare(said, 'ok')) return commit();
  switch (commandIn(said)) {
    case 'save': return commit();
    case 'repeat': return showQuestion(current);
    case 'back': return previous();
    case 'pause': return pause();
    case 'skip': return commit(skipped());
    case 'finish': return showRegister({ spoken: true });
  }
  // Only "no" or "that is wrong" throws an answer away. On a yes or no question a plain "no" is the new answer.
  if (isBare(said, 'reject') && (current.type !== 'yes-no' || !isBare(said, 'no'))) return redo();
  if (++additions > 3) return commit(); // a noisy room must not hold the interview for ever
  const joined = (pending.text + ' ' + said).trim();
  // A pause splits one open answer into pieces: join them.
  if (current.type === 'text') return propose(answerFrom('answered', '', joined));
  if (current.type === 'yes-no') {
    const { value } = ynDetail(said, current.own);
    if (!value && replaces(said)) return redo(); // "no no it is locked": ask again
    return propose(value ? answerFrom('answered', value, said) : { ...pending, text: joined });
  }
  // More about the same question: a new number replaces the old one; items add up unless it began with "no".
  let value;
  if (current.type === 'years') value = yearsValue(said);
  else {
    const found = pickedValues(said, options[current.options]);
    const keep = replaces(said) ? [] : pending.value || [];
    value = found.length ? options[current.options].map(item => item.id)
      .filter(id => found.includes(id) || keep.includes(id)) : null;
  }
  if (value === null && replaces(said)) return redo(); // "no, not that": ask again
  propose(value === null ? { ...pending, text: joined } : answerFrom('answered', '', joined, value));
}

function redo() {
  halt();
  pending = null;
  waiting = null;
  tapped = false;
  choice = noChoice(current);
  answerInput.value = '';
  delete interview.drafts[current.id];
  persist();
  showChips(null);
  updateAnswerControls();
  retry('again');
}

// The answer as the screen has it: a tapped value, or else the value found in the words in the box.
function fromControls() {
  const text = answerInput.value.trim();
  if (choice === 'unsure') return answerFrom('unsure', '', text);
  if (current.type === 'text') return text ? answerFrom('answered', '', text) : null;
  if (current.type === 'yes-no') {
    const value = choice || ynDetail(text, current.own).value;
    return value ? answerFrom('answered', value, text) : null;
  }
  if (current.type === 'years') {
    const value = choice !== '' ? choice : yearsValue(text);
    return value === null ? null : answerFrom('answered', '', text, value);
  }
  const value = choice.length ? choice : pickedValues(text, options[current.options]);
  return value.length ? answerFrom('answered', '', text, value) : null;
}

function commit(answer) {
  answer ||= pending || fromControls();
  if (!answer) {
    voiceNote.textContent = 'Say or tap an answer first, or press Skip.';
    return;
  }
  halt();
  const fromId = current.id;
  recordAnswer(interview, current, answer);
  movedOnAt = Date.now();
  pending = null;
  const path = questionsFor(interview);
  const position = path.findIndex(question => question.id === fromId);
  let next = path[position + 1] || path.find(question => !interview.answers[question.id]);
  if (editing) { // only ask a follow up that the correction has opened, then go back where it came from
    const starter = current.parent || fromId;
    next = path.find(question => question.parent === starter && !interview.answers[question.id]);
  }
  if (next) showQuestion(next);
  else if (editing === 'check') showCheck();
  else showRegister({ spoken: !editing });
}

function previous() {
  const path = questionsFor(interview);
  const back = path[path.findIndex(question => question.id === current.id) - 1];
  if (back) showQuestion(back);
  else ask();
}

function pause() {
  if (!current) return;
  halt();
  paused = true;
  pauseButton.textContent = 'Resume';
  setState('paused');
  say(['paused']);
}

function updateAnswerControls() {
  for (const control of choices.children) {
    const value = control.dataset.choice;
    const on = Array.isArray(choice) ? choice.includes(value) : String(choice) === value;
    control.setAttribute('aria-pressed', String(on));
  }
  byId('save-answer').disabled = !fromControls();
}

function checkpoint() {
  const text = redactIdentifiers(answerInput.value);
  interview.drafts[current.id] = { text, choice };
  byId('answer-note').textContent = text !== answerInput.value
    ? 'A possible identifier will be hidden in the saved copy.'
    : 'Leave out patient names, ID numbers and phone numbers.';
  updateAnswerControls();
  persist();
}

function changeChoice(value) {
  halt();
  tapped = true;
  if (current.type === 'pick') {
    const list = Array.isArray(choice) ? choice : [];
    choice = list.includes(value) ? list.filter(item => item !== value) : [...list, value];
  } else {
    choice = current.type === 'years' && value !== 'permanent' ? Number(value) : value;
  }
  checkpoint();
  pending = fromControls();
  showChips(pending);
  if (current.type === 'pick') return setState('review'); // several may be tapped, so Save closes it
  confirmAnswer();
}

// Words arriving in the box: Wispr Flow, device dictation or the keyboard.
answerInput.addEventListener('input', () => {
  if (!current) return;
  halt(); // the person is writing: stop the app's own microphone and voice
  if (pending && !waiting) waiting = { shown: redactIdentifiers(pending.text), answer: pending };
  pending = null;
  if (!tapped) choice = noChoice(current); // the new words decide
  showChips(null);
  checkpoint();
  if (!autoAdvance.checked) return setState('review');
  setState('typing');
  const mine = turn;
  typeTimer = setTimeout(() => mine === turn && closeTyped(), hasDone(answerInput.value) ? 400 : 2500);
});

function closeTyped() {
  const earlier = waiting;
  waiting = null;
  const text = stripDone(answerInput.value);
  if (!text.trim()) return setState('ready');
  // Words added after the answer was shown are a correction or the rest of it: "no", "skip", or more detail.
  if (earlier?.shown && text.startsWith(earlier.shown) && text.length > earlier.shown.length) {
    pending = earlier.answer;
    return correct(text.slice(earlier.shown.length));
  }
  answerInput.value = text;
  // Words typed after tapping a value are detail, not a new value.
  if (tapped && interpret(current, text).kind === 'notUnderstood') {
    pending = fromControls();
    showChips(pending);
    return confirmAnswer();
  }
  hear(text, true);
}

// ---- your answers: what was said, with no judgement yet ----

function editAnswer(id, from) {
  mouth.unlock();
  editing = from;
  showQuestion(questionsFor(interview).find(question => question.id === id));
}

function showMeta(list) {
  list.replaceChildren(...[
    ['Hospital', interview.hospital], ['Respondent', interview.respondent],
    ['Department', departments[interview.department]], ['Language', languages[interview.language].english],
    ['Date', new Date(interview.createdAt).toLocaleDateString('en-IN')]
  ].map(([label, value]) => {
    const block = element('div');
    block.append(element('dt', label), element('dd', value));
    return block;
  }));
}

function leaveInterview(mode) {
  halt();
  closeMic();
  current = undefined;
  pending = null;
  editing = false;
  interview.mode = mode;
  persist();
}

function showRegister({ spoken = false } = {}) {
  leaveInterview('register');
  const own = sheetOf(interview) === 'own';
  byId('register-help').textContent = own ? 'Edit anything that is wrong. These are your own questions, so nothing is checked.'
    : 'Edit anything that is wrong. Nothing is judged until you ask for the check.';
  const path = questionsFor(interview);
  const unanswered = path.filter(question => !interview.answers[question.id]);
  showMeta(byId('register-meta'));
  byId('register-summary').textContent = unanswered.length
    ? unanswered.length + ' questions are not answered yet.'
    : 'Every question has been covered.';

  const rows = byId('register-rows');
  rows.replaceChildren();
  for (const row of registerFor(interview)) {
    const card = element('article', '', 'record-card');
    card.append(element('h2', row.record));
    for (const item of row.items) {
      const line = element('div', '', 'register-item');
      line.dataset.id = item.id;
      const title = element('div');
      title.append(element('h3', item.topic));
      // "Question 1" alone says nothing, so with your own questions the wording is shown too.
      if (own) title.append(element('p', item.question, 'asked'));
      title.append(element('small', item.status));
      const body = element('div');
      body.append(element('p', item.response || item.status, item.response ? 'reported' : 'gap'));
      if (item.words) body.append(element('p', '“' + item.words + '”', 'said'));
      const edit = button(item.status === 'Unanswered' ? 'Answer' : 'Edit', () => editAnswer(item.id, 'register'), 'quiet');
      edit.setAttribute('aria-label', edit.textContent + ' ' + row.record + ' ' + item.topic);
      line.append(title, body, edit);
      card.append(line);
    }
    rows.append(card);
  }
  byId('continue-button').hidden = !unanswered.length;
  byId('continue-button').onclick = () => {
    mouth.unlock();
    showQuestion(unanswered.find(question => question.id === interview.current) || unanswered[0]);
  };
  moveTo(registerView, byId('register-title'));
  if (spoken) say(['done']);
}

// ---- the final check: only after the person says they are done ----

function mismatchCard(item) {
  const card = element('article', '', 'mismatch' + (item.confirmed ? ' confirmed' : ''));
  card.append(element('h3', item.record), element('p', item.ask, 'mismatch-ask'));
  for (const side of item.answers) {
    const line = element('div', '', 'mismatch-side');
    const text = element('p', side.field + ': ');
    text.append(element('strong', side.value));
    const change = button('Change', () => editAnswer(side.id, 'check'), 'quiet');
    change.setAttribute('aria-label', 'Change ' + side.field + ' for ' + item.record);
    line.append(text, change);
    card.append(line);
  }
  if (item.confirmed) card.append(element('p', 'You confirmed both are right.', 'mismatch-done'));
  else {
    card.append(button('Both are right', () => {
      interview.confirmed = { ...interview.confirmed, [item.key]: item.signature };
      persist();
      showCheck();
    }));
  }
  return card;
}

function tableRow(cells, headings = 1) {
  const line = element('tr');
  line.append(...cells.map((text, i) => element(i < headings ? 'th' : 'td', text)));
  return line;
}

// Audit: one column per record. Walk through: the answers as they were given, one row per question.
function showRecordTable(table) {
  if (sheetOf(interview) !== 'audit') {
    table.replaceChildren(tableRow(['Record', 'Topic', 'Answer'], 3), ...registerFor(interview).flatMap(row =>
      row.items.map(item => tableRow([row.record, sheetOf(interview) === 'own' ? item.question : item.topic,
        item.response || item.status]))));
    return;
  }
  const rows = recordTable(interview);
  table.replaceChildren(tableRow(['Record', ...rows.map(row => row.record)], rows.length + 1),
    ...TABLE_COLUMNS.map(([key, title]) => tableRow([title, ...rows.map(row => row.cells[key])])));
}

// ---- the action list: who will look at each finding. Only on this screen, and never required ----

function refreshActions() {
  const resolved = actionRows.filter(row => row.status === 'resolved').length;
  byId('action-count').textContent = resolved + ' of ' + actionRows.length + ' marked resolved.';
  byId('action-print').replaceChildren(
    tableRow(['Record', 'What to check', 'Who', 'Status', 'Check by', 'Note'], 6),
    ...actionRows.map(row => tableRow([
      row.record, row.why ? row.text + ' Why it matters: ' + row.why : row.text, roleLabel(interview, row.who),
      STATUSES[row.status], row.due, row.note
    ])));
}

function actionLine(row, explain) {
  const line = element('li', '', 'action' + (row.law ? ' law' : ''));
  const what = element('p');
  what.append(element('strong', row.record + ': '), row.text);
  const mark = () => line.classList.toggle('done', row.status === 'resolved');

  // One labelled control that keeps its value as soon as it changes.
  const field = (label, name, control, event) => {
    control.value = row[name];
    control.dataset.field = name;
    control.setAttribute('aria-label', label + ' for ' + row.record + ': ' + row.text);
    control.addEventListener(event, () => {
      setAction(interview, row, name, control.value);
      persist();
      mark();
      refreshActions();
    });
    const wrapper = element('label', label);
    wrapper.append(control);
    return wrapper;
  };
  const select = list => {
    const control = element('select');
    for (const [value, label] of list) control.append(new Option(label, value));
    return control;
  };
  const input = type => {
    const control = element('input');
    control.type = type;
    control.autocomplete = 'off';
    return control;
  };

  // Past days are greyed out in the picker. If one is typed by hand, the date set before comes back: while
  // typing, the box passes through half changed dates, so those are undone too.
  const due = input('date');
  due.min = today();
  let before = row.due;
  due.addEventListener('focus', () => { before = row.due; });
  due.addEventListener('blur', () => {
    if (!due.value || due.value >= today() || due.value === before) return;
    due.value = before;
    setAction(interview, row, 'due', before, ''); // as it was, even if that day has now passed
    persist();
    refreshActions();
    announce('Choose today or a later date.');
  });

  const note = input('text');
  note.maxLength = 300;
  note.addEventListener('change', () => { note.value = row.note; }); // shows a number that was hidden
  const more = element('details');
  more.append(element('summary', 'Date or note'), field('Check by', 'due', due, 'input'),
    field('Note', 'note', note, 'input'));
  more.open = Boolean(row.due || row.note);

  const controls = element('div', '', 'action-controls no-print');
  controls.append(
    field('Who', 'who', select([['', roleLabel(interview, '')], ...Object.entries(ROLES)]), 'change'),
    field('Status', 'status', select(Object.entries(STATUSES)), 'change'),
    more);
  line.append(what);
  if (row.why) {
    const reason = element('details', '', 'why no-print');
    reason.append(element('summary', 'Why it matters'), element('p', row.why));
    reason.open = explain;
    line.append(reason);
  }
  line.append(controls);
  mark();
  return line;
}

function showActions() {
  actionRows = actionsFor(interview);
  byId('guide-note').textContent = actionRows.some(row => row.why) ? guideHeader : '';
  // Each note is open the first time it appears, so it is read without a click. A repeat of it stays closed.
  const first = actionRows.map((row, i) => actionRows.findIndex(other => other.why === row.why) === i);
  byId('check-actions').replaceChildren(...(actionRows.length ? actionRows.map((row, i) => actionLine(row, first[i]))
    : [element('li', 'Nothing from your answers.', 'check-empty')]));
  for (const part of document.querySelectorAll('.action-extra')) part.hidden = !actionRows.length;
  refreshActions();
}

function showCheck({ spoken = false } = {}) {
  leaveInterview('check');
  const { mismatches, todos, unknowns } = checkInterview(interview);
  const open = mismatches.filter(item => !item.confirmed).length;
  const walk = sheetOf(interview) === 'walk';
  const own = sheetOf(interview) === 'own';
  byId('check-scope').textContent = draftScope;
  showMeta(byId('check-meta'));
  byId('check-summary').textContent = (walk ? '' : `${open} to settle, `) +
    `${todos.length} to look at, ${unknowns.length} still unknown. This is a first check, not a complete one.` +
    (walk ? ' Open answers are not compared with each other: use the Audit sheet for that.' : '');
  if (own) {
    byId('check-summary').textContent = 'These are your own questions, so nothing is checked and there are no ' +
      `findings. An empty list here does not mean there is no problem. ${unknowns.length} still unknown.`;
  }
  byId('check-title').textContent = own ? 'Your record' : 'Final check';
  byId('check-mismatch-box').hidden = walk || own;
  byId('check-action-box').hidden = own;

  byId('check-mismatches').replaceChildren(...(mismatches.length ? mismatches.map(mismatchCard)
    : [element('p', 'No two answers disagree.', 'check-empty')]));
  showActions();
  byId('check-unknown-box').hidden = !unknowns.length;
  byId('check-unknowns').replaceChildren(...unknowns.map(item => {
    const line = element('li', item.record + ' · ' + item.field + (own ? ': ' + item.question : '') +
      ' (' + item.why.toLowerCase() + ') ');
    line.append(button('Answer', () => editAnswer(item.id, 'check'), 'quiet'));
    return line;
  }));

  const words = byId('map-words');
  words.textContent = 'Tap a line to see the words behind it.';
  byId('check-map-box').hidden = !drawMap(byId('check-map'), mapFrom(interview), (link, record, place) => {
    words.textContent = record + ' → ' + place + ': ' + (link.words ? '“' + link.words + '”' : 'chosen by tapping');
  });
  showRecordTable(byId('check-table'));
  if (checkView.hidden) moveTo(checkView, byId('check-title'));
  showNext();
  if (spoken && !own) say(['final']); // that message talks about the action list
}

function download(csv, name, message) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const file = document.createElement('a');
  file.href = url;
  file.download = 'hospital-' + name + '-' + interview.department + '.csv';
  document.body.append(file);
  file.click();
  file.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce(message);
}

// ---- setup and wiring ----

const remembered = (() => {
  try { return localStorage.getItem('hospital-voice-language'); } catch { return null; }
})();

for (const [id, details] of Object.entries(languages)) {
  const label = element('label', '', 'language-option');
  const input = element('input');
  input.type = 'radio';
  input.name = 'language';
  input.value = id;
  input.required = true;
  input.checked = id === (Object.hasOwn(languages, remembered) ? remembered : 'en');
  const display = element('span');
  const nativeName = element('b', details.name);
  nativeName.lang = id;
  display.append(nativeName, element('small', details.english));
  if (!details.reviewed) display.append(element('em', 'wording not reviewed'));
  label.append(input, display);
  byId('languages').append(label);
}
showListen(false);
listenButton.addEventListener('click', playInstructions);
setupForm.addEventListener('change', event => {
  if (event.target.name !== 'language') return;
  mouth.stop();
  endInstructions();
  showListen(false);
  listenText.hidden = true;
});
for (const [id, name] of Object.entries(departments)) {
  byId('department').append(new Option(name, id));
}
byId('department').value = 'pharmacy';
for (const [id, sheet] of Object.entries(sheets)) {
  const label = element('label', '', 'sheet-option');
  const input = element('input');
  input.type = 'radio';
  input.name = 'sheet';
  input.value = id;
  input.checked = id === 'audit';
  const display = element('span');
  display.append(element('b', sheet.name), element('small', sheet.note));
  label.append(input, display);
  byId('sheets').append(label);
}
// ---- your own question sheet ----
const voicesNow = () => window.speechSynthesis?.getVoices() || [];
const sheetChosen = () => setupForm.querySelector('input[name=sheet]:checked')?.value;

// With your own questions a language needs every question in it and a voice here. Otherwise all five are on.
function applyLanguages() {
  const own = sheetChosen() === 'own';
  byId('own-panel').hidden = !own;
  const inputs = [...setupForm.querySelectorAll('input[name=language]')];
  for (const input of inputs) {
    const why = own ? whyOff(ownSheet, voicesNow(), input.value) : '';
    input.disabled = Boolean(why);
    let note = input.parentElement.querySelector('.off-why');
    if (!note) input.nextElementSibling.append(note = element('em', '', 'off-why'));
    note.textContent = why;
  }
  const chosen = inputs.find(input => input.checked);
  const first = inputs.find(input => !input.disabled);
  if (chosen?.disabled && first) {
    first.checked = true;
    first.dispatchEvent(new Event('change', { bubbles: true }));
  }
  setupForm.querySelector('.start').disabled = own && !(ownSheet && first);
  if (own && ownSheet) {
    const what = ownSheet.ready ? 'list' : 'file';
    const trouble = first
      ? inputs.some(input => input.disabled) ? ` Languages greyed out above cannot be used with this ${what} here.` : ''
      : voicesNow().length ? ` This browser has no voice for any language in this ${what}.`
        : ` This browser has not reported a voice yet. If nothing changes, it cannot read the ${what} aloud.`;
    const count = `${ownSheet.questions.length} ${ownSheet.questions.length === 1 ? 'question' : 'questions'}`;
    byId('own-status').textContent = (ownSheet.ready
      ? `${ownSheet.name}: ${count} ready. Department set to ${departments[ownSheet.ready.department]}.`
      : `${ownSheet.name}: ${count} read. The file stays in your browser; it is not uploaded.`) + trouble;
  }
}

// A list has been read, or has failed: from a file, or one of the ready lists (`ready`).
function useList(read, name, ready) {
  ownSheet = read.error ? null : { name, ready, ...read };
  for (const choice of byId('samples').children) {
    choice.setAttribute('aria-pressed', String(Boolean(ownSheet) && choice.dataset.file === ready?.file));
  }
  if (ownSheet && ready) byId('department').value = ready.department;
  applyLanguages();
  if (read.error) byId('own-status').textContent = read.error;
  showNext({ follow: true });
}

async function takeFile(file) {
  let read = { error: 'The file is too large. Keep it under 100 KB.' };
  if (file.size <= OWN_LIMITS.bytes) read = readSheet(new TextDecoder('utf-8').decode(await file.arrayBuffer()));
  useList(read, redactIdentifiers(file.name).slice(0, 60));
}

async function takeSample(list) {
  let read = { error: 'Could not open that list. Reload the page and try again.' };
  try {
    const reply = await fetch(`samples/${list.file}.csv`);
    if (reply.ok) read = readSheet(await reply.text());
  } catch { /* said below */ }
  byId('own-file').value = ''; // so the picker does not name a file that is no longer in use
  useList(read, `${list.name} (ready list)`, list);
}

for (const list of SAMPLE_LISTS) {
  const choice = button(list.name, () => takeSample(list), 'secondary sample');
  choice.dataset.file = list.file;
  choice.setAttribute('aria-pressed', 'false');
  byId('samples').append(choice);
}

byId('sheets').addEventListener('change', () => {
  applyLanguages();
  showNext({ follow: true });
});
window.speechSynthesis?.addEventListener?.('voiceschanged', applyLanguages);
// Emptied when the picker is opened, so that a corrected file with the same name is read again.
byId('own-file').addEventListener('click', event => { event.target.value = ''; });
byId('own-file').addEventListener('change', event => event.target.files[0] && takeFile(event.target.files[0]));
byId('own-template').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([ownTemplate], { type: 'text/csv;charset=utf-8' }));
  const link = element('a');
  link.href = url;
  link.download = 'question-template.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
applyLanguages();

byId('register-title').textContent = 'Your answers';
byId('check-eyebrow').textContent = draftTitle;

setupForm.addEventListener('submit', async event => {
  event.preventDefault();
  mouth.unlock();
  announce('');
  const data = Object.fromEntries(new FormData(setupForm));
  delete data['setup-mode'];
  data.hospital = data.hospital.trim() || 'Demo Hospital';
  data.respondent = data.respondent.trim() || 'Demo respondent';
  data.hospital = redactIdentifiers(data.hospital);
  data.respondent = redactIdentifiers(data.respondent);
  try { localStorage.setItem('hospital-voice-language', data.language); } catch { /* only a convenience */ }
  if (data.sheet === 'own') {
    // Checked again at the last moment: a file may have been removed or a voice may have gone.
    if (!ownSheet || whyOff(ownSheet, voicesNow(), data.language)) return applyLanguages();
    data.own = { name: ownSheet.name, questions: ownSheet.questions };
  }
  await detection; // do not start before we know which speech service there is
  interview = newInterview(data);
  showQuestion(questionsFor(interview)[0], { intro: true });
});

// Only a choice the person made is kept, not the switch made when the microphone is refused.
function rememberMode(mode) {
  try { localStorage.setItem('hospital-voice-mode', mode); } catch { /* only a convenience */ }
}

for (const mode of ['mic', 'type']) {
  byId('mode-' + mode + '-setup').addEventListener('change', () => {
    chooseMode(mode);
    rememberMode(mode);
  });
  byId('mode-' + mode).addEventListener('click', async () => {
    halt();
    chooseMode(mode);
    rememberMode(mode);
    announce('');
    if (mode === 'type') {
      closeMic();
      openWatch();
      setState('ready');
      focusBox();
    } else {
      closeWatch();
      if (await openMic()) ask();
    }
  });
}

deleteDialog.addEventListener('close', () => {
  if (deleteDialog.returnValue !== 'delete' || !deletionTarget) return;
  try {
    removeInterview(deletionTarget);
    updateSaved();
    announce('Interview deleted from this browser.');
  } catch {
    announce('This browser could not delete the saved interview.');
  }
  deletionTarget = undefined;
});

answerForm.addEventListener('submit', event => {
  event.preventDefault();
  commit(); // the waiting answer, or else whatever the screen has
});

pauseButton.addEventListener('click', () => paused ? showQuestion(current) : pause());
byId('replay-button').addEventListener('click', () => {
  paused = false;
  pauseButton.textContent = 'Pause';
  ask();
  focusBox();
});
byId('redo-button').addEventListener('click', () => { redo(); focusBox(); });
byId('unknown-button').addEventListener('click', () => commit(answerFrom('unsure', '', answerInput.value.trim())));
byId('skip-button').addEventListener('click', () => commit(skipped()));
byId('previous-button').addEventListener('click', previous);
byId('home-button').addEventListener('click', showHome);
byId('all-button').addEventListener('click', showHome);
byId('register-home').addEventListener('click', showHome);
byId('check-home').addEventListener('click', showHome);
byId('review-button').addEventListener('click', () => { mouth.unlock(); showRegister({ spoken: true }); });
byId('check-button').addEventListener('click', () => { mouth.unlock(); showCheck({ spoken: true }); });
byId('check-back').addEventListener('click', () => showRegister());
byId('export-button').addEventListener('click',
  () => download(createCsv(interview), 'draft-register', 'Draft record downloaded.'));
byId('actions-button').addEventListener('click',
  () => download(createActionCsv(interview), 'action-list', 'Action list downloaded.'));
// An embedded preview, such as an editor's built in browser, ignores print() without a word.
byId('print-button').addEventListener('click', () => {
  let opened = false;
  window.addEventListener('beforeprint', () => { opened = true; }, { once: true });
  window.print();
  setTimeout(() => {
    if (!opened) announce('This window cannot print. Open the page in Edge or Chrome, or use Download CSV.');
  }, 500);
});
autoAdvance.addEventListener('change', () => {
  if (!autoAdvance.checked) {
    halt();
    setState('review');
  } else if (pending) {
    confirmAnswer();
  }
});

byId('global-status').addEventListener('click', () => announce('')); // tap a message to close it

// A key press, perhaps a dictation hotkey, means the person has not finished.
document.addEventListener('keydown', () => holdCountdown?.());

// Wispr Flow types where the cursor is, so the cursor should stay in the answer box.
answerInput.addEventListener('blur', () => setTimeout(() => {
  if (!interviewView.hidden && document.activeElement === document.body) focusBox();
}, 150));

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !interviewView.hidden && !paused && inputMode === 'mic') pause();
});

// Each choice made on the first screen moves the ring to the next one.
for (const [part, id] of [['.language-field', 'languages'], ['.sheet-field', 'sheets']]) {
  byId(id).addEventListener('click', event => event.target.matches('input') && reachedPast(part));
}
setup.querySelector('.mode-field').addEventListener('click',
  event => event.target.matches('input') && reachedPast('.mode-field'));
listenButton.addEventListener('click', () => reachedPast('#listen-button'));
for (const type of ['change', 'blur']) { // blur: the department already shown was the right one
  byId('department').addEventListener(type, () => reachedPast('.department-field'));
}

window.addEventListener('storage', event => {
  if (event.key === storageKey && setup.hidden === false) updateSaved();
});

chooseMode((() => {
  try { return localStorage.getItem('hospital-voice-mode') === 'type' ? 'type' : 'mic'; } catch { return 'mic'; }
})());
const detection = detectSpeech();
try { addExamplesOnce(); } catch { /* a browser that cannot store: updateSaved says so */ }
updateSaved();
