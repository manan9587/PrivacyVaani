import { answerLabels, departments, languages, pickerPrompt, speechCommand, voiceHelp } from './pack.mjs';
import {
  createCsv, draftScope, draftTitle, newInterview, progressOf, questionsFor, readInterviews,
  recordAnswer, redactIdentifiers, registerFor, removeInterview, saveInterview, storageKey
} from './model.mjs';

const byId = id => document.getElementById(id);
const setup = byId('setup');
const interviewView = byId('interview');
const registerView = byId('register');
const setupForm = byId('setup-form');
const answerForm = byId('answer-form');
const answerInput = byId('answer-input');
const questionText = byId('question-text');
const choices = byId('answer-choices');
const voiceButton = byId('voice-button');
const voiceState = byId('voice-state');
const autoListen = byId('auto-listen');
const voiceDialog = byId('voice-dialog');
const deleteDialog = byId('delete-dialog');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

let interview;
let current;
let choice;
let deletionTarget;
let voiceEnabled = false;
let recognition;
let retryTimer;
let emptyVoiceRuns = 0;
let playback = 0;
let storageProblem = '';
let opening = false;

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

function moveTo(view, heading, focus = true) {
  for (const section of [setup, interviewView, registerView]) section.hidden = section !== view;
  if (focus) {
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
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
  }
  announce(storageProblem);
  showSaveStatus();
}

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
    const { starters, handled, pending } = progressOf(session);
    const hasDraft = Boolean(session.drafts[session.current]);
    const status = hasDraft ? 'Unfinished answer saved' :
      pending ? handled + ' of ' + starters + ' starter questions reviewed' : 'Ready for review';
    identity.append(element('span', [
      departments[session.department], languages[session.language].english, status
    ].join(' · '), 'saved-detail'));
    const actions = element('div', '', 'saved-actions');
    actions.append(button(pending || hasDraft ? 'Resume' : 'Open register', () => openSession(session.id)));
    const deleteButton = button('Delete', () => promptDelete(session), 'quiet');
    deleteButton.setAttribute('aria-label', 'Delete interview for ' + session.respondent);
    actions.append(deleteButton);
    row.append(identity, actions);
    list.append(row);
  }
}

function showHome() {
  stopVoice();
  voiceEnabled = false;
  autoListen.checked = false;
  interview = undefined;
  current = undefined;
  announce(storageProblem);
  updateSaved();
  moveTo(setup, byId('setup-title'));
}

function openSession(id) {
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
  const next = path.find(question => question.id === interview.current) ||
    path.find(question => !interview.answers[question.id]);
  showQuestion(next);
}

function promptDelete(session) {
  deletionTarget = session;
  byId('delete-description').textContent =
    session.hospital + ' · ' + session.respondent + '. Its saved answers will be removed from this browser.';
  deleteDialog.returnValue = '';
  deleteDialog.showModal();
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

for (const [id, details] of Object.entries(languages)) {
  const label = element('label', '', 'language-option');
  const input = element('input');
  input.type = 'radio';
  input.name = 'language';
  input.value = id;
  input.required = true;
  const display = element('span');
  const nativeName = element('b', details.name);
  nativeName.lang = id;
  display.append(nativeName, element('small', details.english));
  label.append(input, display);
  byId('languages').append(label);
}
for (const [id, name] of Object.entries(departments)) {
  byId('department').append(new Option(name, id));
}

for (const name of ['hospital', 'respondent']) {
  setupForm.elements[name].addEventListener('input', event => event.target.setCustomValidity(''));
}

setupForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(setupForm));
  for (const name of ['hospital', 'respondent']) {
    data[name] = data[name].trim();
    if (!data[name]) {
      setupForm.elements[name].setCustomValidity('Please enter a name.');
      setupForm.elements[name].reportValidity();
      return;
    }
  }
  interview = newInterview(data);
  setupForm.reset();
  showQuestion(questionsFor(interview)[0], { intro: true });
});

function showQuestion(question, { intro = false } = {}) {
  stopVoice();
  current = question;
  opening = intro;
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
  byId('opening-line').hidden = !intro;
  byId('previous-button').disabled = path[0].id === question.id;
  byId('unknown-button').hidden = question.type === 'yes-no';
  byId('unknown-button').textContent = labels[2];
  byId('unknown-button').lang = locale;
  byId('skip-button').textContent = labels[3];
  byId('skip-button').lang = locale;
  byId('answer-label').textContent = question.type === 'yes-no' ? 'Add detail if needed' : 'Your answer';
  byId('command-help').textContent = voiceHelp[locale];
  byId('command-help').lang = locale;

  const draft = interview.drafts[question.id];
  const saved = interview.answers[question.id];
  choice = draft?.choice ?? (saved?.status === 'unsure' ? 'unsure' : saved?.choice) ?? '';
  answerInput.value = draft?.text ?? saved?.text ?? '';
  byId('answer-note').textContent = 'Use the answer box for typing, device dictation or Wispr Flow.';
  answerInput.lang = locale;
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
  updateAnswerControls();
  updateVoiceControls();
  persist();
  moveTo(interviewView, questionText);
  playQuestion({ intro });
}

function updateAnswerControls() {
  for (const control of choices.children) {
    control.setAttribute('aria-pressed', String(control.dataset.choice === choice));
  }
  byId('save-answer').disabled = current.type === 'yes-no' ? !choice : !answerInput.value.trim();
}

function changeChoice(value) {
  choice = value;
  checkpoint();
}

function checkpoint() {
  if (!current) return;
  const text = redactIdentifiers(answerInput.value);
  interview.drafts[current.id] = { text, choice };
  const redacted = text !== answerInput.value;
  byId('answer-note').textContent = redacted
    ? 'A possible identifier will be masked in the saved copy.'
    : 'Check your answer before saving.';
  updateAnswerControls();
  persist();
}

answerInput.addEventListener('input', checkpoint);

function submitAnswer(status) {
  const text = answerInput.value.trim();
  if (!status && (current.type === 'yes-no' ? !choice : !text)) {
    voiceState.textContent = current.type === 'yes-no' ? pickerPrompt[interview.language] : 'Give an answer first.';
    return;
  }
  const answerStatus = status || (choice === 'unsure' ? 'unsure' : 'answered');
  const answer = {
    status: answerStatus,
    choice: answerStatus === 'answered' && current.type === 'yes-no' ? choice : '',
    text: answerStatus === 'skipped' ? '' : text
  };
  const fromId = current.id;
  recordAnswer(interview, current, answer);
  const path = questionsFor(interview);
  const position = path.findIndex(question => question.id === fromId);
  const next = path[position + 1] || path.find(question => !interview.answers[question.id]);
  if (next) showQuestion(next);
  else showRegister();
}

answerForm.addEventListener('submit', event => {
  event.preventDefault();
  submitAnswer();
});

function playQuestion({ intro = false } = {}) {
  stopVoice();
  const ticket = playback;
  const key = interview.language;
  const prompts = [];
  if (intro) {
    prompts.push({ text: languages.gu.intro, lang: 'gu' });
    if (key !== 'gu') prompts.push({ text: languages[key].intro, lang: key });
  }
  const prompt = current.prompts[key] + (current.type === 'yes-no' && autoListen.checked ? ' ' + pickerPrompt[key] : '');
  prompts.push({ text: prompt, lang: key });
  let failed = false;

  function afterPlayback() {
    if (ticket !== playback || interviewView.hidden || document.hidden) return;
    voiceState.textContent = failed
      ? 'Some prompts could not play. Check that your device has a ' +
        languages[key].english + ' voice, or read the question above.'
      : '';
    if (voiceEnabled && autoListen.checked) startListening();
  }

  function speakNext() {
    if (ticket !== playback) return;
    const line = prompts.shift();
    if (!line) {
      afterPlayback();
      return;
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      failed = true;
      speakNext();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(spokenTerms(line.text, line.lang));
    utterance.lang = languages[line.lang].locale;
    const voices = speechSynthesis.getVoices();
    const compatible = voices.filter(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === line.lang);
    utterance.voice = compatible.find(voice => voice.localService) ?? compatible[0] ?? null;
    if (!utterance.voice && voices.length) {
      failed = true;
      speakNext();
      return;
    }
    utterance.rate = 0.9;
    utterance.onend = () => {
      clearTimeout(watchdog);
      speakNext();
    };
    utterance.onerror = () => {
      clearTimeout(watchdog);
      failed = true;
      speakNext();
    };
    const watchdog = setTimeout(() => {
      if (ticket !== playback) return;
      utterance.onend = null;
      utterance.onerror = null;
      speechSynthesis.cancel();
      failed = true;
      speakNext();
    }, 14000);
    speechSynthesis.speak(utterance);
  }
  voiceState.textContent = 'Playing question…';
  speakNext();
}

const workTerms = {
  gu: { H1: 'એચ વન', OPD: 'ઓ પી ડી', TPA: 'ટી પી એ', ABHA: 'આભા', register: 'રજિસ્ટર', prescription: 'પ્રિસ્ક્રિપ્શન', WhatsApp: 'વોટ્સએપ' },
  hi: { H1: 'एच वन', OPD: 'ओ पी डी', TPA: 'टी पी ए', ABHA: 'आभा', register: 'रजिस्टर', prescription: 'प्रिस्क्रिप्शन', WhatsApp: 'व्हाट्सऐप' },
  mr: { H1: 'एच वन', OPD: 'ओ पी डी', TPA: 'टी पी ए', ABHA: 'आभा', register: 'रजिस्टर', prescription: 'प्रिस्क्रिप्शन', WhatsApp: 'व्हॉट्सॲप' },
  kn: { H1: 'ಎಚ್ ವನ್', OPD: 'ಓ ಪಿ ಡಿ', TPA: 'ಟಿ ಪಿ ಎ', ABHA: 'ಆಭಾ', register: 'ರಿಜಿಸ್ಟರ್', prescription: 'ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್', WhatsApp: 'ವಾಟ್ಸಾಪ್' }
};

function spokenTerms(text, lang) {
  return text.replace(/\b(H1|OPD|TPA|ABHA|register|prescription|WhatsApp)\b/gi, key =>
    workTerms[lang][key] || workTerms[lang][key.toLowerCase()] || workTerms[lang].WhatsApp
  );
}

function updateVoiceControls() {
  voiceButton.disabled = !SpeechRecognition;
  voiceButton.textContent = recognition ? 'Stop listening' : voiceEnabled ? 'Speak answer' : 'Enable microphone';
  byId('voice-options').hidden = !voiceEnabled;
  if (!SpeechRecognition) {
    voiceButton.title = 'Try device dictation or type in the answer box.';
    voiceButton.textContent = 'Browser microphone unavailable';
  }
}

function stopVoice() {
  playback++;
  window.speechSynthesis?.cancel();
  clearTimeout(retryTimer);
  if (recognition) {
    const session = recognition;
    recognition = undefined;
    session.abort();
  }
  voiceState.textContent = '';
  updateVoiceControls();
}

function handleTranscript(transcript) {
  const action = speechCommand(transcript);
  if (action === 'repeat') {
    playQuestion();
    return;
  }
  if (action === 'pause') {
    showHome();
    return;
  }
  if (action === 'skip' || action === 'save') {
    submitAnswer(action === 'skip' ? 'skipped' : undefined);
    return;
  }
  if (current.type === 'yes-no' && ['yes', 'no', 'unsure'].includes(action)) {
    changeChoice(action);
    return;
  }
  if (current.type === 'text' && action === 'unsure') {
    submitAnswer('unsure');
    return;
  }
  answerInput.value = [answerInput.value.trimEnd(), transcript.trim()].filter(Boolean).join(' ').slice(0, 2400);
  checkpoint();
  if (current.type === 'yes-no' && !choice) voiceState.textContent = pickerPrompt[interview.language];
}

function startListening() {
  if (!SpeechRecognition || recognition || !current || interviewView.hidden || document.hidden) return;
  const session = new SpeechRecognition();
  recognition = session;
  session.lang = languages[interview.language].locale;
  session.continuous = autoListen.checked;
  session.interimResults = false;
  let received = false;
  let retry = true;
  session.onstart = () => {
    if (recognition === session) voiceState.textContent = 'Listening…';
  };
  session.onresult = event => {
    if (recognition !== session) return;
    for (let index = event.resultIndex; index < event.results.length; index++) {
      if (recognition !== session) break;
      if (event.results[index].isFinal) {
        received = true;
        emptyVoiceRuns = 0;
        handleTranscript(event.results[index][0].transcript);
      }
    }
  };
  session.onerror = event => {
    if (recognition !== session) return;
    if (event.error === 'no-speech') {
      voiceState.textContent = 'No speech detected. Try again or type your answer.';
      return;
    }
    retry = false;
    autoListen.checked = false;
    voiceState.textContent = ['not-allowed', 'service-not-allowed'].includes(event.error)
      ? 'Microphone permission is unavailable. You can type or use device dictation.'
      : 'Browser dictation is unavailable. You can type or use device dictation.';
  };
  session.onend = () => {
    if (recognition !== session) return;
    recognition = undefined;
    updateVoiceControls();
    if (!retry) return;
    if (!received) emptyVoiceRuns++;
    voiceState.textContent = received ? 'Dictation ready to review.' : 'No speech detected.';
    if (autoListen.checked && emptyVoiceRuns < 3) retryTimer = setTimeout(startListening, 400);
    else if (autoListen.checked) {
      autoListen.checked = false;
      voiceState.textContent = 'Microphone paused. Select Speak answer to try again.';
    }
  };
  try {
    session.start();
    updateVoiceControls();
  } catch {
    recognition = undefined;
    autoListen.checked = false;
    voiceState.textContent = 'Browser dictation could not start. You can type or use device dictation.';
    updateVoiceControls();
  }
}

voiceButton.addEventListener('click', () => {
  if (!voiceEnabled) {
    voiceDialog.returnValue = '';
    voiceDialog.showModal();
    return;
  }
  if (recognition) {
    autoListen.checked = false;
    stopVoice();
    voiceState.textContent = 'Microphone paused.';
    return;
  }
  stopVoice();
  emptyVoiceRuns = 0;
  startListening();
});

voiceDialog.addEventListener('close', () => {
  if (voiceDialog.returnValue !== 'enable' || interviewView.hidden) return;
  voiceEnabled = true;
  stopVoice();
  emptyVoiceRuns = 0;
  startListening();
});

autoListen.addEventListener('change', () => {
  stopVoice();
  emptyVoiceRuns = 0;
  if (autoListen.checked) startListening();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden || interviewView.hidden) return;
  autoListen.checked = false;
  stopVoice();
});

function showRegister() {
  stopVoice();
  autoListen.checked = false;
  current = undefined;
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
    ['Interview status', unanswered ? 'In progress' : 'Reviewed all questions']
  ]) {
    const block = element('div');
    block.append(element('dt', label), element('dd', value));
    metadata.append(block);
  }
  const rows = byId('register-rows');
  rows.replaceChildren();
  for (const row of registerFor(interview)) {
    const card = element('article', '', 'record-card');
    card.append(element('h2', row.record));
    for (const item of row.items) {
      const line = element('div', '', 'register-item');
      const title = element('div');
      title.append(element('h3', item.topic), element('small', item.id + ' · ' + item.status));
      const reported = element('p', item.response || item.status, item.status === 'Reported' ? 'reported' : 'gap');
      const edit = button(item.status === 'Unanswered' ? 'Answer' : 'Edit', () => showQuestion(
        questionsFor(interview).find(question => question.id === item.id)
      ), 'quiet');
      edit.setAttribute('aria-label', edit.textContent + ' ' + item.id + ' ' + item.topic);
      line.append(title, reported, edit);
      card.append(line);
    }
    rows.append(card);
  }
  byId('continue-button').hidden = !unanswered;
  byId('continue-button').onclick = () => {
    const existing = path.find(question => question.id === interview.current && !interview.answers[question.id]);
    showQuestion(existing || unanswered);
  };
  moveTo(registerView, byId('register-title'));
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

byId('home-button').addEventListener('click', showHome);
byId('pause-button').addEventListener('click', showHome);
byId('register-home').addEventListener('click', showHome);
byId('review-button').addEventListener('click', showRegister);
byId('export-button').addEventListener('click', downloadRegister);
byId('replay-button').addEventListener('click', () => playQuestion({ intro: opening }));
byId('unknown-button').addEventListener('click', () => submitAnswer('unsure'));
byId('skip-button').addEventListener('click', () => submitAnswer('skipped'));
byId('previous-button').addEventListener('click', () => {
  const path = questionsFor(interview);
  const back = path[path.findIndex(question => question.id === current.id) - 1];
  if (back) showQuestion(back);
});

window.addEventListener('storage', event => {
  if (event.key === storageKey && setup.hidden === false) updateSaved();
});

updateSaved();
updateVoiceControls();
