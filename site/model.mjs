import { departments, languages, pack, packVersion } from './pack.mjs';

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

export function redactIdentifiers(value) {
  return value
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[a-z]{2,}/giu, '[email redacted]')
    .replace(/(?<!\p{Nd})(?:\p{Nd}{2}[ -]\p{Nd}{4}[ -]\p{Nd}{4}[ -]\p{Nd}{4}|\p{Nd}{4}[ -]\p{Nd}{4}[ -]\p{Nd}{4}|\p{Nd}{12,14})(?!\p{Nd})/gu, '[ID redacted]')
    .replace(/(?<!\p{Nd})(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\p{Nd})/g, '[phone redacted]');
}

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
  const response = [choice, answer.text].filter(Boolean).join(' — ');
  return { status: 'Reported', response };
}

export function registerFor(interview) {
  const rows = new Map();
  for (const question of questionsFor(interview)) {
    if (!rows.has(question.record)) rows.set(question.record, { record: question.record, items: [] });
    const { status, response } = answerSummary(interview.answers[question.id]);
    rows.get(question.record).items.push({
      id: question.id, topic: question.field, question: question.prompts[interview.language],
      status, response
    });
  }
  return [...rows.values()];
}

export function createCsv(interview) {
  const fields = [
    'Hospital', 'Respondent', 'Department', 'Interview language', 'Record / activity',
    'Question ID', 'Topic', 'Question asked', 'Status', 'Reported answer', 'Pack', 'Register scope'
  ];
  const rows = [fields];
  for (const entry of registerFor(interview)) {
    for (const item of entry.items) {
      rows.push([
        interview.hospital, interview.respondent, departments[interview.department],
        languages[interview.language].english, entry.record, item.id, item.topic, item.question,
        item.status, item.response, packVersion, draftScope
      ]);
    }
  }
  const quoteCell = value => {
    const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + rows.map(row => row.map(quoteCell).join(',')).join('\r\n') + '\r\n';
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
