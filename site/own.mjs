// own.mjs: a question list the hospital brings as a CSV file. Answers are recorded; nothing is checked, because
// the findings belong to the app's own questions. The file is treated as untrusted text. Pure logic, tested.
import { languages } from './pack.mjs';

export const OWN_LIMITS = { bytes: 100_000, questions: 30, characters: 300 };
export const OWN_RECORD = 'Your questions';

// Ready lists that come with the app, in samples/. Picking one also picks the department it belongs to.
export const SAMPLE_LISTS = [
  { file: 'reception', name: 'Reception', department: 'opd' },
  { file: 'laboratory', name: 'Laboratory', department: 'lab' },
  { file: 'billing-insurance', name: 'Billing and insurance', department: 'billing' },
  { file: 'ward-nursing', name: 'Ward and nursing', department: 'opd' },
  { file: 'backups-logins', name: 'Backups and logins', department: 'records' }
];

const LOST = 'Some letters were lost. In Excel, use Save as, then “CSV UTF-8 (Comma delimited)”.';

// The first row says which column is what. A language column may be headed by its name or its two letter code.
const HEADINGS = new Map([
  ['type', 'type'], ['answer type', 'type'],
  ...Object.entries(languages).flatMap(([code, language]) =>
    [code, language.english, language.name].map(name => [name.toLowerCase(), code]))
]);
const TYPES = new Map([
  ['', 'text'], ['open', 'text'], ['text', 'text'], ['yes/no', 'yes-no'], ['yes-no', 'yes-no'], ['yesno', 'yes-no'],
  ['yes or no', 'yes-no']
]);

// Comma separated text with quotes, doubled quotes and line breaks inside quotes. Excel in some regions writes
// semicolons or tabs, so the separator is the one the first line uses most.
export function csvRows(text) {
  const clean = text.replace(/^﻿/, '');
  const head = clean.split(/\r?\n/, 1)[0];
  const separator = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (clean[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"' && !cell.trim()) { cell = ''; quoted = true; }
    else if (char === separator) { rows.at(-1).push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[i + 1] === '\n') i++;
      rows.at(-1).push(cell);
      cell = '';
      rows.push([]);
    } else cell += char;
  }
  rows.at(-1).push(cell);
  return rows.filter(row => row.some(value => value.trim()));
}

// {questions, languages} or {error}. `languages` are those in which every question is filled in.
export function readSheet(text) {
  if (text.length > OWN_LIMITS.bytes) return { error: 'The file is too large. Keep it under 100 KB.' };
  // An .xlsx workbook is a zip file, which starts with these four bytes.
  if (text.startsWith('PK\u0003\u0004')) {
    return { error: 'This is an Excel workbook. In Excel, use Save as, then “CSV UTF-8 (Comma delimited)”.' };
  }
  if (text.includes('�')) return { error: LOST };
  const [head, ...rows] = csvRows(text);
  const columns = (head || []).map(value => HEADINGS.get(value.trim().toLowerCase()));
  const present = Object.keys(languages).filter(code => columns.includes(code));
  if (!present.length) {
    return { error: 'The first row must name the languages, for example: Type, English, Hindi.' };
  }
  if (!rows.length) return { error: 'There are no questions under the first row.' };
  if (rows.length > OWN_LIMITS.questions) return { error: `Use ${OWN_LIMITS.questions} questions at most.` };
  const questions = [];
  for (const [index, row] of rows.entries()) {
    const at = code => (row[columns.indexOf(code)] || '').replace(/\s+/g, ' ').trim();
    const typeText = columns.includes('type') ? at('type').toLowerCase() : '';
    const type = TYPES.get(typeText);
    if (!type) return { error: `Question ${index + 1}: the type must be “open” or “yes/no”, not “${typeText.slice(0, 30)}”.` };
    const prompts = Object.fromEntries(present.map(code => [code, at(code)]).filter(([, value]) => value));
    // Excel writes a question mark for each letter it cannot save.
    if (Object.entries(prompts).some(([code, value]) => code !== 'en' && /\?{3,}/.test(value))) return { error: LOST };
    if (!Object.keys(prompts).length) return { error: `Question ${index + 1} has no wording.` };
    if (Object.values(prompts).some(value => value.length > OWN_LIMITS.characters)) {
      return { error: `Question ${index + 1} is longer than ${OWN_LIMITS.characters} characters.` };
    }
    questions.push({ type, prompts });
  }
  const complete = present.filter(code => questions.every(question => question.prompts[code]));
  if (!complete.length) return { error: 'No language has every question filled in.' };
  return { questions, languages: complete };
}

// The uploaded questions in the shape the interview already uses. `line` names what is spoken: there are no
// recordings for these, so the browser's own voice reads them.
export function ownQuestions(interview) {
  return interview.own.questions.map((question, index) => {
    const id = 'Q' + (index + 1);
    return {
      id, key: id, line: id, department: interview.department, record: OWN_RECORD, field: 'Question ' + (index + 1),
      type: question.type, prompts: question.prompts, followups: {}, own: true
    };
  });
}

// Whether the browser lists a voice for the language. An empty list means it has not reported its voices yet.
export const canSpeak = (voices, code) =>
  voices.some(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === code);

// Why a language cannot be chosen for this sheet, or '' when it can.
export function whyOff(sheet, voices, code) {
  if (!sheet) return 'Add a file first';
  if (!sheet.languages.includes(code)) return 'Not in this sheet';
  if (!canSpeak(voices, code)) return 'No voice in this browser';
  return '';
}

export const ownTemplate = '﻿Type,English,Gujarati,Hindi,Marathi,Kannada\r\n' +
  'yes/no,Is the backup kept in a different room?,,,,\r\n' +
  'open,"Who looks after the backup, by role?",,,,\r\n';
