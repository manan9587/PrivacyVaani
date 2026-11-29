// check.mjs: the final check, run only after the person is done. On the Audit sheet it compares the fixed values
// they saw and could change; no free sentence is interpreted there. The Walk through sheet is not checked for
// mismatches. Pure logic, tested by checks.mjs.
import { why } from './guide.mjs';
import { departments, languages, packVersion, records, sheets } from './pack.mjs';
import {
  draftScope, hasRedaction, questionsFor, redactIdentifiers, registerFor, sheetOf, valueText
} from './model.mjs';
import { periodsIn, yearsValue } from './voice.mjs';

// Two answers about one record that are worth reading together. Both may turn out to be right.
const MISMATCHES = [
  { id: 'named-unlocked', a: 'named', b: 'locked', when: f => f.named === 'yes' && f.locked === 'no',
    ask: 'It is not locked, yet only named people open it. Who can reach it when nobody is watching?' },
  { id: 'named-whatsapp', a: 'named', b: 'whatsapp', when: f => f.named === 'yes' && f.whatsapp === 'yes',
    ask: 'It goes on WhatsApp. Who is in the chat, and is it still limited to named people?' },
  { id: 'outside-places', a: 'places', b: 'outside', when: f => f.outside === 'no' && f.places?.includes('outside'),
    ask: 'It is kept in the cloud or outside, yet nobody outside gets it. Does whoever holds it count as outside?' },
  { id: 'years-destroyed', a: 'years', b: 'destroyed', when: f => typeof f.years === 'number' && f.destroyed === 'no',
    ask: 'It is kept for a set time but not destroyed afterwards. Is that a minimum, or should it be destroyed then?' },
  { id: 'forever-destroyed', a: 'years', b: 'destroyed',
    when: f => f.years === 'permanent' && f.destroyed === 'yes',
    ask: 'It is kept permanently, and also destroyed. Is that the same copy?' }
];

// Checked at source. Other findings carry no law in their text; their notes are in guide.mjs.
const H1_RULE = 'Kept under three years. Drugs Rules, rule 65 (G.S.R. 588(E), 2013): Schedule H1 register records ' +
  'are maintained for three years.';
const HIDDEN = 'A number or ID was spoken and hidden. Record the kind of data, not the number.';

// Things to go and look at, most serious first. `uses` names the answers each one came from.
const TODOS = [
  { id: 'h1-years', uses: ['years'], text: H1_RULE,
    when: (f, record) => record.id === 'h1' && typeof f.years === 'number' && f.years < 3 },
  { id: 'agreement', uses: ['outside', 'agreement'], when: f => f.outside === 'yes' && f.agreement === 'no',
    text: 'It is said to go outside without a written agreement. Ask whoever keeps contracts to confirm.' },
  { id: 'agreement-unknown', uses: ['outside', 'agreement'], when: f => f.outside === 'yes' && !f.agreement,
    text: 'It goes outside the hospital. Check whether there is a written agreement.' },
  { id: 'phone', uses: ['whatsapp', 'places'], when: f => f.whatsapp === 'yes' || f.places?.includes('phone'),
    text: 'It goes through phones. Check whose phones, personal or shared, whether copies are still there, and any ' +
      'linked computer or automatic backup.' },
  { id: 'unlocked', uses: ['locked'], when: f => f.locked === 'no',
    text: 'Not locked or behind a password. Check who can reach it, and whether anything else limits access.' },
  { id: 'computer', uses: ['places', 'named'], when: f => f.places?.includes('computer') && f.named === 'no',
    text: 'On a computer that is not limited to named people. Check logins, shared passwords and how access is ' +
      'traced.' },
  { id: 'open-access', uses: ['places', 'named'], when: f => f.named === 'no' && !f.places?.includes('computer'),
    text: 'Not limited to named people. Find out who can open it and who needs it for their work.' },
  { id: 'id-numbers', uses: ['details'], when: f => f.details?.includes('idnumber'),
    text: 'It holds ID numbers. Find out which ID, what it is used for, and whether the number is copied or only ' +
      'viewed.' },
  { id: 'holder', uses: ['places'], when: f => f.places?.includes('outside'),
    text: 'Kept in the cloud or with someone outside. Check who runs it, who can view or get a copy, and who can ' +
      'restore it.' },
  { id: 'agreement-yes', uses: ['outside', 'agreement'], when: f => f.outside === 'yes' && f.agreement === 'yes',
    text: 'There is a written agreement. Find out whether they work for the hospital or use it for themselves, and ' +
      'whether the agreement covers security.' },
  { id: 'never-destroyed', uses: ['years', 'destroyed'], when: f => f.destroyed === 'no' && f.years === undefined,
    text: 'It is said not to be destroyed. Confirm how long it must be kept, from when, and whether anything holds ' +
      'it, before deciding to erase.' },
  { id: 'forever', uses: ['years'], when: f => f.years === 'permanent',
    text: 'Kept permanently. Check the reason, and whether anything requires it.' },
  { id: 'backup', uses: ['places'], when: f => f.places?.includes('computer'),
    text: 'It is on a computer. Ask IT how work continues if the system fails, and when recovery was last tested.' }
];

const answersOf = (interview, record) =>
  questionsFor(interview).filter(question => question.recordId === record.id);

// The values that were actually answered, by question key: { named: 'yes', years: 2, places: ['file'] }.
function factsFor(interview, record) {
  const facts = {};
  for (const question of answersOf(interview, record)) {
    const answer = interview.answers[question.id];
    if (answer?.status === 'answered') facts[question.key] = answer.choice || answer.value;
  }
  return facts;
}

const recordsOf = interview => records.filter(record => record.department === interview.department);

function unknownsOf(interview) {
  return questionsFor(interview).filter(question => interview.answers[question.id]?.status !== 'answered')
    .map(question => {
      const answer = interview.answers[question.id];
      const why = !answer ? 'Not asked' : answer.status === 'skipped' ? 'Skipped' : 'Not sure';
      return { id: question.id, record: question.record, field: question.field, why,
        question: question.prompts[interview.language] };
    });
}

// The Walk through sheet: the same warnings as before, from yes or no answers and the H1 period.
function walkTodos(interview) {
  const todos = [];
  const add = (rank, id, question, text) => todos.push({
    rank, id, record: question.record, text,
    evidence: JSON.stringify([interview.answers[question.id].choice, interview.answers[question.id].text])
  });
  for (const question of questionsFor(interview)) {
    const answer = interview.answers[question.id];
    if (!answer) continue;
    if (hasRedaction(answer.text || '')) add(9, 'number', question, HIDDEN);
    if (answer.status !== 'answered') continue;
    if (question.id === 'H1') {
      const value = yearsValue(answer.text);
      if (periodsIn(answer.text).length > 1) {
        add(1, 'h1-many', question, 'More than one period was said. Confirm which applies.');
      } else if (value === null) {
        add(1, 'h1-none', question, 'No clear period was heard. Ask for the number of years.');
      } else if (value !== 'permanent' && value < 3) add(0, 'h1-years', question, H1_RULE);
    }
    if (question.id === 'H4' && answer.choice === 'yes') {
      add(2, 'phone', question, 'Prescriptions travel on WhatsApp. Check who still holds a copy.');
    }
    if (['H7', 'H10', 'H12'].includes(question.id) && answer.choice === 'yes') {
      add(3, 'agreement-unknown', question, 'It leaves the hospital. Confirm who receives it and under what agreement.');
    }
  }
  return todos;
}

function auditFindings(interview) {
  const mismatches = [];
  const todos = [];
  for (const record of recordsOf(interview)) {
    const facts = factsFor(interview, record);
    const questions = answersOf(interview, record);
    const side = key => {
      const question = questions.find(item => item.key === key);
      return { id: question.id, field: question.field, value: valueText(question, interview.answers[question.id]) };
    };
    for (const rule of MISMATCHES.filter(item => item.when(facts))) {
      const key = record.id + ':' + rule.id;
      // "Both are right" stands only while the two answers stay the same.
      const signature = JSON.stringify([facts[rule.a], facts[rule.b]]);
      mismatches.push({
        key, signature, record: record.name, ask: rule.ask, answers: [side(rule.a), side(rule.b)],
        confirmed: interview.confirmed?.[key] === signature
      });
    }
    for (const rule of TODOS.filter(item => item.when(facts, record))) {
      todos.push({
        id: rule.id, record: record.name, text: rule.text, rank: TODOS.indexOf(rule),
        evidence: JSON.stringify(rule.uses.map(key => facts[key] ?? null))
      });
    }
    const hidden = questions.filter(question => hasRedaction(interview.answers[question.id]?.text || ''));
    if (hidden.length) {
      todos.push({
        id: 'number', record: record.name, rank: TODOS.length, text: HIDDEN,
        evidence: JSON.stringify(hidden.map(question => question.id))
      });
    }
  }
  return { mismatches, todos };
}

export function checkInterview(interview) {
  // The findings belong to the app's own questions, so an uploaded sheet gets none.
  const found = sheetOf(interview) === 'own' ? { mismatches: [], todos: [] }
    : sheetOf(interview) === 'walk' ? { mismatches: [], todos: walkTodos(interview) } : auditFindings(interview);
  found.todos.sort((a, b) => a.rank - b.rank);
  return { ...found, unknowns: unknownsOf(interview) };
}

// ---- the action list: who looks at what. The person sets it after the check; the app never assigns anyone ----

// Roles, not names. The department keys come first so that a department has its own suggested role.
export const ROLES = {
  pharmacy: 'Pharmacy lead', lab: 'Lab lead', records: 'Medical records lead', billing: 'Billing lead',
  opd: 'OPD lead', it: 'IT', privacy: 'Privacy lead', admin: 'Hospital administrator'
};
export const STATUSES = { open: 'Open', checking: 'Checking', resolved: 'Resolved' };

// Until someone chooses, the department's own lead is shown, and marked as only a suggestion.
export const roleLabel = (interview, who) => ROLES[who] || ROLES[interview.department] + ' (suggested)';

// One row for each pair of answers still to settle, each thing to look at, and each record with unknown answers.
export function actionsFor(interview) {
  if (sheetOf(interview) === 'own') return [];
  const { mismatches, todos, unknowns } = checkInterview(interview);
  const found = new Map();
  const add = (key, type, record, text, evidence, reason = '', law = false) => {
    const row = found.get(key);
    if (row) row.evidence += evidence; // the same warning from two answers is one action
    else found.set(key, { key, type, record, text, evidence, why: reason, law });
  };
  for (const item of mismatches.filter(entry => !entry.confirmed)) {
    add('disagree:' + item.key, 'Answers to check', item.record, 'Check these two answers. ' + item.ask,
      item.signature, why[item.key.split(':')[1]]);
  }
  for (const item of todos) {
    add(`check:${item.record}:${item.id}`, 'To check', item.record, item.text, item.evidence, why[item.id],
      item.id === 'h1-years');
  }
  const missing = new Map();
  for (const item of unknowns) missing.set(item.record, [...(missing.get(item.record) || []), item.field]);
  for (const [record, fields] of missing) {
    add('find:' + record, 'Still unknown', record, 'Find out: ' + fields.join(', ') + '.', JSON.stringify(fields));
  }
  return [...found.values()].map(row => {
    const set = interview.actions?.[row.key] || {};
    return {
      ...row,
      who: Object.hasOwn(ROLES, set.who) ? set.who : '',
      // A status was about the answers as they were then. If they have changed, it is open again.
      status: set.evidence === row.evidence && Object.hasOwn(STATUSES, set.status) ? set.status : 'open',
      due: set.due || '',
      note: set.note || ''
    };
  });
}

// Today on this computer, as a date box writes it: year-month-day.
export const today = () => new Date().toLocaleDateString('en-CA');

// `field` is who, status, due or note. A long number typed into a note is hidden, as in an answer.
export function setAction(interview, row, field, value, now = today()) {
  if (field === 'due' && value && value < now) return; // a check cannot be planned for a day already gone
  row[field] = field === 'note' ? redactIdentifiers(value).trim() : value;
  const { who, status, due, note, evidence } = row;
  interview.actions = { ...interview.actions, [row.key]: { who, status, due, note, evidence } };
}

export const TABLE_COLUMNS = [
  ['details', 'Patient details'], ['places', 'Where kept'], ['locked', 'Locked'], ['named', 'Named people only'],
  ['whatsapp', 'On WhatsApp'], ['outside', 'Goes outside'], ['agreement', 'Written agreement'],
  ['years', 'Years kept'], ['destroyed', 'Destroyed afterwards']
];

// Audit sheet: one row per record, the record of processing in plain words.
export function recordTable(interview) {
  return recordsOf(interview).map(record => {
    const cells = {};
    for (const question of answersOf(interview, record)) {
      cells[question.key] = valueText(question, interview.answers[question.id]) || 'Unknown';
    }
    // The agreement question is only asked when something goes outside.
    cells.agreement ??= cells.outside === 'No' ? 'Not needed' : 'Unknown';
    const words = answersOf(interview, record)
      .map(question => [question.field, interview.answers[question.id]?.text])
      .filter(([, text]) => text)
      .map(([field, text]) => field + ': ' + text);
    return { id: record.id, record: record.name, cells, words };
  });
}

// Which record goes where, for the picture. `risk` is 'high', 'watch' or 'ok'; `words` is what was said.
// Only the Audit sheet has fixed places, so only it has a picture.
export function mapFrom(interview) {
  if (sheetOf(interview) !== 'audit') return { records: [], places: [], links: [] };
  const labels = {
    file: 'File or cupboard', room: 'Record room', computer: 'Computer', phone: 'Phone',
    outside: 'Cloud or outside', whatsapp: 'WhatsApp', outsider: 'Someone outside the hospital'
  };
  const links = [];
  const list = recordsOf(interview).map(record => {
    const facts = factsFor(interview, record);
    const said = key => interview.answers[record.id + '-' + key]?.text || '';
    const link = (place, risk, key) => links.push({ record: record.id, place, risk, words: said(key) });
    for (const place of facts.places || []) {
      const exposed = place === 'phone' || place === 'outside' || facts.locked === 'no';
      link(place, exposed ? 'watch' : 'ok', 'places');
    }
    if (facts.whatsapp === 'yes') link('whatsapp', 'high', 'whatsapp');
    if (facts.outside === 'yes') link('outsider', facts.agreement === 'yes' ? 'watch' : 'high', 'outside');
    return { id: record.id, name: record.name, years: facts.years };
  });
  const places = Object.keys(labels).filter(id => links.some(link => link.place === id))
    .map(id => ({ id, label: labels[id] }));
  return { records: list, places, links };
}

const quoteCell = value => {
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + String(safe).replaceAll('"', '""') + '"';
};
const toCsv = rows => '﻿' + rows.map(row => row.map(quoteCell).join(',')).join('\r\n') + '\r\n';

export function createActionCsv(interview) {
  const rows = [['Hospital', 'Department', 'Interview date', 'Record', 'Type', 'What to check', 'Who', 'Status',
    'Check by', 'Note', 'Why it matters', 'Sheet', 'Register scope']];
  const date = new Date(interview.createdAt).toLocaleDateString('en-CA');
  for (const row of actionsFor(interview)) {
    rows.push([interview.hospital, departments[interview.department], date, row.record, row.type, row.text,
      roleLabel(interview, row.who), STATUSES[row.status], row.due, row.note, row.why,
      sheets[sheetOf(interview)].name, draftScope]);
  }
  return toCsv(rows);
}

export function createCsv(interview) {
  const walk = sheetOf(interview) !== 'audit'; // one row per question
  const who = [interview.hospital, interview.respondent, departments[interview.department],
    languages[interview.language].english];
  who.push(new Date(interview.createdAt).toLocaleDateString('en-CA')); // year-month-day
  const start = ['Hospital', 'Respondent', 'Department', 'Interview language', 'Interview date'];
  const pack = sheetOf(interview) === 'own' ? 'Own questions: ' + interview.own.name
    : packVersion + (walk ? ', Walk through' : ', Audit');
  const end = [pack, draftScope];
  const { mismatches, todos } = checkInterview(interview);
  const about = record => todos.filter(item => item.record === record).map(item => item.text).join(' | ');

  if (walk) { // one row per question: the answers are the person's own words
    const rows = [[...start, 'Record', 'Topic', 'Question asked', 'Status', 'Answer', 'Words said', 'What to check',
      'Pack', 'Register scope']];
    for (const entry of registerFor(interview)) {
      for (const item of entry.items) {
        rows.push([...who, entry.record, item.topic, item.question, item.status, item.response, item.words,
          about(entry.record), ...end]);
      }
    }
    return toCsv(rows);
  }

  const rows = [[...start, 'Record', ...TABLE_COLUMNS.map(([, title]) => title),
    'Answers that do not agree', 'What to check', 'Words said', 'Pack', 'Register scope']];
  for (const row of recordTable(interview)) {
    const disagree = mismatches.filter(item => item.record === row.record)
      .map(item => item.ask + (item.confirmed ? ' (confirmed by the person)' : ''));
    rows.push([...who, row.record, ...TABLE_COLUMNS.map(([key]) => row.cells[key]), disagree.join(' | '),
      about(row.record), row.words.join(' | '), ...end]);
  }
  return toCsv(rows);
}
