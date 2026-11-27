import { answerLabels, departments, languages, spokenLines, voiceHelp } from './pack.mjs';
import {
  createCsv, draftScope, draftTitle, newInterview, progressOf, questionsFor, readInterviews,
  recordAnswer, redactIdentifiers, registerFor, removeInterview, saveInterview, storageKey
} from './model.mjs';
import { clean, commandIn, hasDone, interpret, isBare, isEditCommand, stripDone, termsIn, ynDetail } from './voice.mjs';
import { browserCanListen, createEars, openVoiceWatch } from './ears.mjs';
import { createMouth } from './mouth.mjs';

const byId = id => document.getElementById(id);
const setup = byId('setup');
const interviewView = byId('interview');
const registerView = byId('register');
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
const TYPED_CONFIRM_MS = 6000; // Wispr Flow delivers words only after you stop, so allow longer
const QUIET_AFTER_TALK_MS = 5000;  // after talking stops, time for Wispr Flow to deliver the words
const LONGEST_HOLD_MS = 20000;     // a noisy room must not hold the interview for ever
const LATE_NO_MS = 15000;          // a "no" this soon after moving on means the answer just saved
const STATE_TEXT = {
  speaking: 'Asking…',
  listening: 'Listening. Speak now.',
  hearing: 'Hearing you…',
  working: 'Writing it down…',
  confirm: 'Moving on shortly. Say “no” if it is wrong.',
  holding: 'Waiting for your words…',
  typing: 'Taking your words. It moves on after a pause.',
  review: 'Check the answer, then press Save.',
  ready: 'Speak with Wispr Flow into the box, or type.',
  paused: 'Paused. Nothing is being heard.',
  idle: ''
};

const ears = createEars();
const mouth = createMouth();

let interview;
let current;
let choice = '';
let pending = null;       // the answer waiting in the correction window
let deletionTarget;
let storageProblem = '';
let speechService = 'none'; // 'server', 'browser' or 'none'
let micOpen = false;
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
let editing = false;      // one entry is being corrected from the register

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

function announce(message) {
  byId('global-status').textContent = message;
  byId('global-status').hidden = !message;
}

function moveTo(view, heading) {
  for (const section of [setup, interviewView, registerView]) section.hidden = section !== view;
  window.scrollTo(0, 0);
  heading?.focus({ preventScroll: true });
}

function showSaveStatus() {
  for (const id of ['interview-save', 'register-save']) {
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
  let keyMissing = false;
  try {
    const reply = await fetch('api/status');
    if (reply.ok) {
      server = (await reply.json()).stt;
      keyMissing = !server;
    }
  } catch { /* a static host has no API: the browser's own speech is used */ }
  speechService = server ? 'server' : browserCanListen() ? 'browser' : 'none';

  byId('speech-badge').textContent = server ? 'Speech service: Google Gemini' :
    (keyMissing ? 'Gemini key not set. ' : '') +
    (speechService === 'browser' ? 'Using this browser’s speech recognition.' : 'This browser cannot listen.');
  byId('voice-notice').textContent = (server
    ? 'With the microphone on, your speech is sent to Google Gemini to be turned into text. This app keeps no audio.'
    : speechService === 'browser'
      ? 'With the microphone on, your speech may be sent to your browser’s speech provider. This app keeps no audio.'
      : 'Use Wispr Flow, device dictation or the keyboard.') +
    ' With Wispr Flow, the app only notices that you are talking, so it can wait for you.';
  if (speechService === 'none') chooseMode('type');
  byId('mode-mic-setup').disabled = speechService === 'none';
}

function chooseMode(mode) {
  inputMode = mode;
  byId('mode-mic-setup').checked = mode === 'mic';
  byId('mode-type-setup').checked = mode === 'type';
  byId('mode-mic').setAttribute('aria-pressed', String(mode === 'mic'));
  byId('mode-type').setAttribute('aria-pressed', String(mode === 'type'));
}

async function openMic() {
  if (micOpen) return true;
  try {
    await ears.prepare(speechService);
    micOpen = true;
  } catch (error) {
    chooseMode('type');
    announce(error.name === 'NotAllowedError'
      ? 'The browser is blocking the microphone, so the app went back to Wispr Flow / keyboard. To fix it, click the ' +
        'icon left of the web address, set Microphone to Allow, and reload the page.'
      : (error.message || 'The microphone could not be opened.') + ' Use Wispr Flow or type.');
  }
  return micOpen;
}

function closeMic() {
  ears.release();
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
  voiceState.textContent = STATE_TEXT[name];
  voiceState.dataset.state = name;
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
}

function showChips(answer) {
  chips.replaceChildren();
  if (!answer || !current) return;
  const labels = answerLabels[interview.language];
  const add = (text, kind) => chips.append(element('span', text, 'chip' + (kind ? ' ' + kind : '')));
  if (answer.status === 'unsure') add(labels[2], 'warn');
  else if (current.type === 'yes-no') add(labels[answer.choice === 'yes' ? 0 : 1], 'main');
  for (const term of termsIn(answer.text)) add(term);
  if (redactIdentifiers(answer.text) !== answer.text) add('Number hidden', 'warn');
  if (answer.flag) add(answer.flag, 'warn');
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
      open ? handled + ' of ' + starters + ' starter questions reviewed' : 'Ready for review';
    identity.append(element('span', [
      departments[session.department], languages[session.language].english, status
    ].join(' · '), 'saved-detail'));
    const actions = element('div', '', 'saved-actions');
    actions.append(button(open || hasDraft ? 'Resume' : 'Open register', () => openSession(session.id)));
    const deleteButton = button('Delete', () => promptDelete(session), 'quiet');
    deleteButton.setAttribute('aria-label', 'Delete interview for ' + session.respondent);
    actions.append(deleteButton);
    row.append(identity, actions);
    list.append(row);
  }
}

function showHome() {
  halt();
  closeMic();
  interview = undefined;
  current = undefined;
  pending = null;
  editing = false;
  announce(storageProblem);
  updateSaved();
  moveTo(setup, byId('setup-title'));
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
    showRegister();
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

async function showQuestion(question, { intro = false } = {}) {
  halt();
  current = question;
  pending = null;
  waiting = null;
  paused = false;
  misses = silences = additions = 0;
  interview.mode = 'interview';
  interview.current = question.id;
  const path = questionsFor(interview);
  const { handled, starters } = progressOf(interview);
  const locale = interview.language;
  const labels = answerLabels[locale];

  byId('interview-dept').textContent = departments[interview.department] + ' · ' + interview.hospital;
  byId('progress-text').textContent = handled + ' of ' + starters + ' starter questions reviewed';
  byId('progress').max = starters;
  byId('progress').value = handled;
  byId('question-tag').textContent = question.parent ? question.record + ' · Follow-up' : question.record;
  byId('question-id').textContent = question.id;
  questionText.textContent = question.prompts[locale];
  questionText.lang = locale;
  byId('question-english').textContent = locale === 'en' ? '' : question.prompts.en;
  byId('opening-line').textContent = languages[locale].intro;
  byId('opening-line').lang = locale;
  byId('opening-line').hidden = !intro;
  byId('previous-button').disabled = path[0].id === question.id;
  byId('unknown-button').hidden = question.type === 'yes-no';
  byId('unknown-button').textContent = labels[2];
  byId('skip-button').textContent = labels[3];
  byId('answer-label').textContent = question.type === 'yes-no' ? 'Add detail if needed' : 'Your answer';
  byId('command-help').textContent = voiceHelp[locale];
  byId('command-help').lang = locale;
  pauseButton.textContent = 'Pause';
  voiceNote.textContent = '';

  const draft = interview.drafts[question.id];
  const saved = interview.answers[question.id];
  choice = draft?.choice ?? (saved?.status === 'unsure' ? 'unsure' : saved?.choice) ?? '';
  answerInput.value = draft?.text ?? saved?.text ?? '';
  answerInput.lang = locale;
  byId('answer-note').textContent = 'Leave out patient names, ID numbers and phone numbers.';
  choices.replaceChildren();
  choices.hidden = question.type !== 'yes-no';
  if (!choices.hidden) {
    for (const [index, value] of ['yes', 'no', 'unsure'].entries()) {
      const control = button(labels[index], () => changeChoice(value));
      control.dataset.choice = value;
      control.lang = locale;
      choices.append(control);
    }
  }
  showChips(null);
  updateAnswerControls();
  persist();
  moveTo(interviewView);
  focusBox();
  // Selected, so that dictating again replaces an earlier answer instead of adding to it.
  if (inputMode === 'type' && answerInput.value) answerInput.select();

  const mine = turn;
  if (inputMode === 'type') openWatch(); // not awaited: the question is asked whether or not this is allowed
  if (inputMode === 'mic' && !micOpen) await openMic();
  if (mine === turn) ask({ intro });
}

async function say(keys) {
  const locale = interview.language;
  const lines = spokenLines(locale);
  const played = await mouth.say(keys.map(key => ({ key, text: lines[key], lang: locale })));
  return played;
}

async function ask({ intro = false } = {}) {
  halt();
  const mine = turn;
  setState('speaking');
  const played = await say(intro ? ['intro', current.id] : [current.id]);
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
  if (inputMode !== 'mic' || !micOpen) {
    setState('ready');
    focusBox();
    return;
  }
  const mine = turn;
  mouth.beep();
  setState('listening');
  const result = await ears.listen({
    locale: languages[interview.language].locale,
    onSpeech: () => mine === turn && setState('hearing'),
    onWorking: () => mine === turn && setState('working')
  });
  if (mine !== turn || result.cancelled) return;
  if (result.error) return micFailed(result.error, listen);
  if (!result.text) {
    // Nobody answered: ask once more, then wait. A question is never skipped for silence.
    if (++silences >= 2) return pause();
    return ask();
  }
  silences = 0;
  hear(result.text);
}

// The speech service refused or could not be reached. Try the browser's own recognition before giving up.
async function micFailed(message, resume) {
  halt();
  closeMic();
  if (speechService === 'server' && browserCanListen()) {
    speechService = 'browser';
    byId('speech-badge').textContent = 'Gemini unavailable. Using this browser’s speech recognition.';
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

function answerFrom(status, chosen, text, flag = '') {
  return status === 'unsure' || chosen === 'unsure'
    ? { status: 'unsure', choice: '', text, flag }
    : { status, choice: chosen, text, flag };
}

// What was said (by voice, or typed into the box) in answer to the current question.
function hear(text, fromBox = false) {
  halt();
  // On an open question a bare "no" is never an answer. It is a correction, often one that arrived late.
  if (current.type !== 'yes-no' && isBare(clean(stripDone(text)), 'reject')) return rejected();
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
    case 'finish': return showRegister();
    case 'editCommand':
      return ++misses >= 3 ? commit(skipped()) : retry('edit');
    case 'notUnderstood':
      if (++misses >= 2) {
        return propose(answerFrom('unsure', '', result.text, 'Yes or no was not understood. Ask again.'));
      }
      return retry('pick');
    case 'unsure':
      return propose(answerFrom('unsure', '', result.text));
    default:
      return propose(answerFrom('answered', result.choice, result.text, result.flag));
  }
}

// Show what was understood and give a short window to correct it. Silence means it is right.
function propose(answer) {
  pending = answer;
  movedOnAt = 0; // from now on a "no" is about this answer, not the one before
  if (current.type === 'yes-no') choice = answer.status === 'unsure' ? 'unsure' : answer.choice;
  answerInput.value = redactIdentifiers(answer.text);
  interview.drafts[current.id] = { text: answerInput.value, choice };
  persist();
  updateAnswerControls();
  showChips(answer);
  confirmAnswer();
}

async function confirmAnswer() {
  clearTimeout(confirmTimer);
  if (!autoAdvance.checked) return setState('review');
  const mine = turn;
  if (inputMode !== 'mic' || !micOpen) return typedCountdown();
  setState('confirm');
  startCountdown(CONFIRM_MS);
  const result = await ears.listen({
    locale: languages[interview.language].locale,
    maxWait: CONFIRM_MS,
    onSpeech: () => {
      if (mine !== turn) return;
      stopCountdown();
      setState('hearing');
    },
    onWorking: () => mine === turn && setState('working')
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
    case 'finish': return showRegister();
  }
  if (isEditCommand(said)) return redo();
  if (++additions > 3) return commit(); // a noisy room must not hold the interview for ever
  if (current.type === 'yes-no') {
    const detail = ynDetail(said);
    if (detail.value) {
      return propose(answerFrom('answered', detail.value, said,
        detail.conflict ? 'Both yes and no were said. The last one was taken.' : ''));
    }
    return propose({ ...pending, text: (pending.text + ' ' + said).trim() });
  }
  if (isBare(said, 'reject')) return redo();
  // A pause splits one answer into pieces: join them.
  return propose(answerFrom('answered', '', (pending.text + ' ' + said).trim(), pending.flag));
}

function redo() {
  halt();
  pending = null;
  waiting = null;
  choice = '';
  answerInput.value = '';
  delete interview.drafts[current.id];
  persist();
  showChips(null);
  updateAnswerControls();
  retry('again');
}

function fromControls() {
  const text = answerInput.value.trim();
  if (current.type === 'yes-no') return choice ? answerFrom('answered', choice, text) : null;
  return text ? answerFrom('answered', '', text) : null;
}

function commit(answer) {
  answer ||= pending || fromControls();
  if (!answer) {
    voiceNote.textContent = current.type === 'yes-no' ? 'Choose yes, no or not sure first.' : 'Give an answer first.';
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
  if (editing) { // only ask a follow up that the correction has opened, then go back to the list
    const starter = current.parent || fromId;
    next = path.find(question => question.parent === starter && !interview.answers[question.id]);
  }
  if (next) showQuestion(next);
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
    control.setAttribute('aria-pressed', String(control.dataset.choice === choice));
  }
  byId('save-answer').disabled = current.type === 'yes-no' ? !choice : !answerInput.value.trim();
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
  choice = value;
  checkpoint();
  pending = fromControls();
  showChips(pending);
  confirmAnswer();
}

// Words arriving in the box: Wispr Flow, device dictation or the keyboard.
answerInput.addEventListener('input', () => {
  if (!current) return;
  halt(); // the person is writing: stop the app's own microphone and voice
  if (pending && !waiting) waiting = { shown: redactIdentifiers(pending.text), answer: pending };
  pending = null;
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
  // Detail typed after a Yes or No button is detail, not a new yes or no.
  if (current.type === 'yes-no' && choice && !ynDetail(text).value && !commandIn(text)) {
    pending = fromControls();
    showChips(pending);
    return confirmAnswer();
  }
  hear(text, true);
}

// ---- the register ----

function showRegister({ spoken = false } = {}) {
  halt();
  closeMic();
  current = undefined;
  pending = null;
  editing = false;
  interview.mode = 'register';
  const path = questionsFor(interview);
  const unanswered = path.find(question => !interview.answers[question.id]);
  persist();
  byId('register-title').textContent = draftTitle;
  byId('register-scope').textContent = draftScope;
  const metadata = byId('register-meta');
  metadata.replaceChildren();
  for (const [label, value] of [
    ['Hospital', interview.hospital], ['Respondent', interview.respondent],
    ['Department', departments[interview.department]], ['Language', languages[interview.language].english],
    ['Date', new Date(interview.updatedAt).toLocaleDateString('en-IN')],
    ['Interview status', unanswered ? 'In progress' : 'All questions covered']
  ]) {
    const block = element('div');
    block.append(element('dt', label), element('dd', value));
    metadata.append(block);
  }

  const register = registerFor(interview);
  const flags = register.flatMap(row => row.items).map(item => item.flag).filter(Boolean);
  const toCheck = flags.filter(flag => flag.level === 'check').length;
  byId('register-summary').textContent = flags.length
    ? `${toCheck} to check and ${flags.length - toCheck} still missing. They are listed first.`
    : 'Nothing was flagged. A person should still confirm the reported details.';

  const rows = byId('register-rows');
  rows.replaceChildren();
  for (const row of register) {
    const card = element('article', '', 'record-card');
    card.append(element('h2', row.record));
    for (const item of row.items) {
      const line = element('div', '', 'register-item' + (item.flag ? ' flag-' + item.flag.level : ''));
      const title = element('div');
      title.append(element('h3', item.topic), element('small', item.id + ' · ' + item.status));
      const body = element('div');
      body.append(element('p', item.response || item.status, item.status === 'Reported' ? 'reported' : 'gap'));
      if (item.flag) body.append(element('p', item.flag.text, 'flag-text'));
      const edit = button(item.status === 'Unanswered' ? 'Answer' : 'Edit', () => {
        mouth.unlock();
        editing = true;
        showQuestion(questionsFor(interview).find(question => question.id === item.id));
      }, 'quiet');
      edit.setAttribute('aria-label', edit.textContent + ' ' + item.id + ' ' + item.topic);
      line.append(title, body, edit);
      card.append(line);
    }
    rows.append(card);
  }
  byId('continue-button').hidden = !unanswered;
  byId('continue-button').onclick = () => {
    mouth.unlock();
    showQuestion(path.find(question => question.id === interview.current && !interview.answers[question.id]) ||
      unanswered);
  };
  moveTo(registerView, byId('register-title'));
  if (spoken) say(['done']);
}

function downloadRegister() {
  const blob = new Blob([createCsv(interview)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const file = document.createElement('a');
  file.href = url;
  file.download = 'hospital-draft-register-' + interview.department + '.csv';
  document.body.append(file);
  file.click();
  file.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce('Draft register CSV downloaded.');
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
for (const [id, name] of Object.entries(departments)) {
  byId('department').append(new Option(name, id));
}
byId('department').value = 'pharmacy';

setupForm.addEventListener('submit', async event => {
  event.preventDefault();
  mouth.unlock();
  announce('');
  const data = Object.fromEntries(new FormData(setupForm));
  delete data['setup-mode'];
  data.hospital = data.hospital.trim() || 'Demo Hospital';
  data.respondent = data.respondent.trim() || 'Demo respondent';
  try { localStorage.setItem('hospital-voice-language', data.language); } catch { /* only a convenience */ }
  await detection; // do not start before we know which speech service there is
  if (inputMode === 'mic') await openMic();
  interview = newInterview(data);
  showQuestion(questionsFor(interview)[0], { intro: true });
});

for (const mode of ['mic', 'type']) {
  byId('mode-' + mode + '-setup').addEventListener('change', () => chooseMode(mode));
  byId('mode-' + mode).addEventListener('click', async () => {
    halt();
    chooseMode(mode);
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
  commit(); // the waiting answer keeps its warning; otherwise whatever is in the box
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
byId('review-button').addEventListener('click', () => showRegister());
byId('export-button').addEventListener('click', downloadRegister);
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

window.addEventListener('storage', event => {
  if (event.key === storageKey && setup.hidden === false) updateSaved();
});

chooseMode('mic');
const detection = detectSpeech();
updateSaved();
