// model.mjs: which questions an interview has, what was answered, and how it is kept in the browser.
import { ownQuestions } from './own.mjs';
import { departments, languages, options, packs, unitLabels } from './pack.mjs';
import { asciiDigits } from './voice.mjs';

export const storageKey = 'hospital-voice-register.v2';
export const draftTitle = 'Draft data handling register';
export const draftScope = 'For discovery and review only. Does not certify compliance.';

export function newInterview(data, now = new Date().toISOString(), id = crypto.randomUUID()) {
  return {
    id, ...data, createdAt: now, updatedAt: now, revision: 0,
    answers: {}, drafts: {}, confirmed: {}, current: null, mode: 'interview'
  };
}

export const sheetOf = interview => interview.sheet === 'own' && interview.own ? 'own'
  : interview.sheet === 'walk' ? 'walk' : 'audit';

export function questionsFor(interview) {
  const asked = sheetOf(interview) === 'own' ? ownQuestions(interview)
    : packs[sheetOf(interview)].filter(question => question.department === interview.department);
  return asked.flatMap(question => {
    const answer = interview.answers[question.id];
    const branch = answer?.status === 'answered' ? (answer.choice || 'answered') : answer?.status;
    return [question, ...(question.followups[branch] || []).map(followup => ({ ...followup, parent: question.id }))];
  });
}

export function progressOf(interview) {
  const questions = questionsFor(interview);
  return {
    starters: questions.filter(question => !question.parent).length,
    handled: questions.filter(question => !question.parent && interview.answers[question.id]).length,
    pending: questions.filter(question => !interview.answers[question.id]).length
  };
}

// A number read out digit by digit, as words, and a short hospital ID said with its name.
const DIGIT_WORD = '(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|शून्य|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|' +
  'दोन|पाच|सहा|नऊ|શૂન્ય|એક|બે|ત્રણ|ચાર|પાંચ|છ|સાત|આઠ|નવ|ಸೊನ್ನೆ|ಒಂದು|ಎರಡು|ಮೂರು|ನಾಲ್ಕು|ಐದು|ಆರು|ಏಳು|ಎಂಟು|ಒಂಬತ್ತು)';
const SPOKEN_NUMBER = new RegExp(`(?<![\\p{L}\\p{M}])(?:${DIGIT_WORD}[\\s,.-]+){6,}${DIGIT_WORD}(?![\\p{L}\\p{M}])`, 'giu');
const NAMED_ID = /\b(UHID|MRD|IPD|ABHA|patient id|patient number)((?:\s*(?:number|no\.?|id|is))*\s*[:#-]?\s*)(?!(?:19|20)\d\d\b)\d{3,}/gi;

// A register records kinds of data, never the data itself. Emails, PAN and long digit runs
// (Aadhaar, ABHA, phone, account numbers), including Indian script digits, are hidden before saving.
export function redactIdentifiers(value) {
  const hide = text => text
    .replace(SPOKEN_NUMBER, '[ID redacted]')
    .replace(NAMED_ID, '$1$2[ID redacted]')
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[a-z]{2,}/giu, '[email redacted]')
    .replace(/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/g, '[PAN redacted]')
    .replace(/\b[A-Z]{5}[ -]\d{4}[ -]?[A-Z]\b/g, '[PAN redacted]') // spelled out: capitals only
    .replace(/(?:\+91[ -]?)?\(?\d(?:[ ./,()-]{0,3}\d){8,}/g, run => {
      if (run.match(/\d+/g).every(group => /^(19|20)\d\d$/.test(group))) return run; // a list of years
      const digits = run.replace(/\D/g, '').length;
      return digits === 10 || (run.startsWith('+91') && digits === 12) ? '[phone redacted]' : '[ID redacted]';
    });
  const plain = asciiDigits(value);
  const hidden = hide(plain);
  return hidden === plain ? value : hidden;
}

export const hasRedaction = text => /\[(ID|phone|email|PAN) redacted\]/.test(text);

export function recordAnswer(interview, question, answer) {
  const previous = questionsFor(interview);
  interview.answers[question.id] = { ...answer, text: redactIdentifiers(answer.text || '').trim() };
  delete interview.drafts[question.id];
  const activeIds = new Set(questionsFor(interview).map(item => item.id));
  for (const item of previous) {
    if (!activeIds.has(item.id)) {
      delete interview.answers[item.id];
      delete interview.drafts[item.id];
    }
  }
}

export function periodText(years, language = 'en') {
  if (years === 'permanent') return unitLabels.permanent[language];
  const months = years < 1;
  const count = Number((months ? years * 12 : years).toFixed(1));
  let unit = unitLabels[months ? 'months' : 'years'][language];
  if (language === 'en' && count === 1) unit = unit.slice(0, -1);
  return count + ' ' + unit;
}

export const optionLabel = (question, id, language = 'en') =>
  options[question.options].find(item => item.id === id)?.label[language] ?? id;

// The captured value in words: "Yes", "3 years", "File or cupboard, Computer", or an open answer as said.
export function valueText(question, answer) {
  if (answer?.status !== 'answered') return '';
  if (question.type === 'text') return answer.text;
  if (question.type === 'yes-no') return { yes: 'Yes', no: 'No' }[answer.choice] ?? '';
  if (question.type === 'years') return periodText(answer.value);
  return answer.value.map(id => optionLabel(question, id)).join(', ');
}

const STATUS = { answered: 'Answered', skipped: 'Skipped', unsure: 'Not sure' };

// What was answered, record by record, in the order asked. No judgement here: that is the final check.
export function registerFor(interview) {
  const rows = new Map();
  for (const question of questionsFor(interview)) {
    if (!rows.has(question.record)) rows.set(question.record, { record: question.record, items: [] });
    const answer = interview.answers[question.id];
    rows.get(question.record).items.push({
      id: question.id, topic: question.field, question: question.prompts[interview.language],
      status: answer ? STATUS[answer.status] : 'Unanswered',
      response: valueText(question, answer),
      words: question.type === 'text' && answer?.status === 'answered' ? '' : answer?.text || '' // not twice
    });
  }
  return [...rows.values()];
}

export function readInterviews(storage = localStorage) {
  const saved = JSON.parse(storage.getItem(storageKey) || '[]');
  if (!Array.isArray(saved)) throw new Error('Invalid interview store');
  return saved.filter(item =>
    item && typeof item.id === 'string' && typeof item.hospital === 'string' &&
    typeof item.respondent === 'string' && Object.hasOwn(languages, item.language) &&
    Object.hasOwn(departments, item.department) && item.answers && item.drafts
  );
}

export function saveInterview(interview, storage = localStorage, now = new Date().toISOString()) {
  const existing = readInterviews(storage);
  const stored = existing.find(item => item.id === interview.id);
  if ((!stored && interview.revision) || (stored && stored.revision !== interview.revision)) {
    throw new Error('This interview changed in another tab. Reopen it from the saved list.');
  }
  const saved = { ...interview, revision: interview.revision + 1, updatedAt: now };
  storage.setItem(storageKey, JSON.stringify([saved, ...existing.filter(item => item.id !== interview.id)]));
  Object.assign(interview, { updatedAt: saved.updatedAt, revision: saved.revision });
}

export function removeInterview(interview, storage = localStorage) {
  storage.setItem(storageKey, JSON.stringify(readInterviews(storage).filter(item => item.id !== interview.id)));
}
