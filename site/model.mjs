import { departments, languages, pack, packVersion } from './pack.mjs';
import { asciiDigits, periodInYears } from './voice.mjs';

export const storageKey = 'hospital-voice-register.v1';
export const draftTitle = 'Draft data handling register';
export const draftScope = 'For discovery and review only. Does not certify compliance.';

export function newInterview(data, now = new Date().toISOString(), id = crypto.randomUUID()) {
  return {
    id, ...data, createdAt: now, updatedAt: now, revision: 0,
    answers: {}, drafts: {}, current: null, mode: 'interview'
  };
}

export function questionsFor(interview) {
  return pack.filter(question => question.department === interview.department).flatMap(question => {
    const answer = interview.answers[question.id];
    const branch = answer?.status === 'answered' ? (answer.choice || 'answered') : answer?.status;
    return [question, ...(question.followups[branch] || []).map(followup => ({
      ...followup, parent: question.id, record: question.record, department: question.department
    }))];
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

// A register records kinds of data, never the data itself. Emails, PAN and long digit runs
// (Aadhaar, ABHA, phone, account numbers), including Indian script digits, are hidden before saving.
export function redactIdentifiers(value) {
  const hide = text => text
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[a-z]{2,}/giu, '[email redacted]')
    .replace(/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/g, '[PAN redacted]')
    .replace(/(?:\+91[ -]?)?\d(?:[ -]?\d){8,}/g, run => {
      const digits = run.replace(/\D/g, '').length;
      return digits === 10 || (run.startsWith('+91') && digits === 12) ? '[phone redacted]' : '[ID redacted]';
    });
  const plain = asciiDigits(value);
  const hidden = hide(plain);
  return hidden === plain ? value : hidden;
}

const hasRedaction = text => /\[(ID|phone|email|PAN) redacted\]/.test(text);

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

export function answerSummary(answer) {
  if (!answer) return { status: 'Unanswered', response: '' };
  if (answer.status === 'skipped') return { status: 'Skipped', response: '' };
  if (answer.status === 'unsure') return { status: 'Unsure', response: answer.text || '' };
  const choice = { yes: 'Yes', no: 'No' }[answer.choice];
  // "Yes: yes, on the work phone" reads badly, so drop a leading yes or no word from the detail.
  const lead = /^(yes|no|हाँ|हां|नहीं|નહીં|હા|ના|होय|हो|नाही|ಹೌದು|ಇಲ್ಲ)(?=[\s,.।!]|$)[\s,.।!]*/i;
  const detail = choice ? (answer.text || '').replace(lead, '') : answer.text;
  const response = [choice, detail].filter(Boolean).join(': ');
  return { status: 'Reported', response };
}

// Rows a person must look at. "check" is a possible problem, "gap" is simply missing.
export function flagFor(question, answer) {
  const gap = text => ({ level: 'gap', text });
  const check = text => ({ level: 'check', text });
  if (!answer) return gap('Not asked yet.');
  if (answer.status === 'skipped') return gap('Skipped. Ask again.');
  if (hasRedaction(answer.text || '')) {
    return check('A number or ID was hidden. Record the kind of data, not the number.');
  }
  if (answer.flag) return check(answer.flag);
  if (answer.status === 'unsure') return gap('Not sure. Find out who knows.');
  if (question.id === 'H1') {
    const years = periodInYears(answer.text || '');
    if (years === null) return check('No period was heard. Ask for the number of years.');
    if (years < 3) {
      return check('Reported period is under 3 years. Drugs Rules, rule 65 (G.S.R. 588(E), 2013): ' +
        'Schedule H1 register records are maintained for three years.');
    }
  }
  if (question.id === 'H4' && answer.choice === 'yes') {
    return check('Prescriptions travel on WhatsApp. Check who still holds a copy.');
  }
  if (['H7', 'H10', 'H12'].includes(question.id) && answer.choice === 'yes') {
    return check('Leaves the hospital. Confirm who receives it and under what agreement.');
  }
  return null;
}

export function registerFor(interview) {
  const rows = new Map();
  for (const question of questionsFor(interview)) {
    if (!rows.has(question.record)) rows.set(question.record, { record: question.record, items: [] });
    const answer = interview.answers[question.id];
    const { status, response } = answerSummary(answer);
    rows.get(question.record).items.push({
      id: question.id, topic: question.field, question: question.prompts[interview.language],
      status, response, flag: flagFor(question, answer)
    });
  }
  // Records with something to check come first, then records with gaps.
  const rank = row => row.items.some(item => item.flag?.level === 'check') ? 0 :
    row.items.some(item => item.flag) ? 1 : 2;
  return [...rows.values()].sort((a, b) => rank(a) - rank(b));
}

export function createCsv(interview) {
  const fields = [
    'Hospital', 'Respondent', 'Department', 'Interview language', 'Record / activity',
    'Question ID', 'Topic', 'Question asked', 'Status', 'Reported answer', 'To check', 'Pack', 'Register scope'
  ];
  const rows = [fields];
  for (const entry of registerFor(interview)) {
    for (const item of entry.items) {
      rows.push([
        interview.hospital, interview.respondent, departments[interview.department],
        languages[interview.language].english, entry.record, item.id, item.topic, item.question,
        item.status, item.response, item.flag?.text || '', packVersion, draftScope
      ]);
    }
  }
  const quoteCell = value => {
    const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '﻿' + rows.map(row => row.map(quoteCell).join(',')).join('\r\n') + '\r\n';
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
