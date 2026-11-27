// check.mjs: the final check, run only after the person is done. On the Audit sheet it compares the fixed values
// they saw and could change; no free sentence is interpreted there. The Walk through sheet is not checked for
// mismatches. Pure logic, tested by checks.mjs.
import { departments, languages, packVersion, records } from './pack.mjs';
import { draftScope, hasRedaction, questionsFor, registerFor, sheetOf, valueText } from './model.mjs';
import { periodsIn } from './voice.mjs';

// Two answers about one record that cannot easily both be true.
const MISMATCHES = [
  { id: 'named-unlocked', a: 'named', b: 'locked', when: f => f.named === 'yes' && f.locked === 'no',
    ask: 'It is not locked. How is it limited to named people?' },
  { id: 'named-whatsapp', a: 'named', b: 'whatsapp', when: f => f.named === 'yes' && f.whatsapp === 'yes',
    ask: 'Everyone in a chat can see and forward it. Is it still limited to named people?' },
  { id: 'outside-places', a: 'places', b: 'outside', when: f => f.outside === 'no' && f.places?.includes('outside'),
    ask: 'It is kept in the cloud or outside, yet nobody outside gets it. Which is right?' },
  { id: 'years-destroyed', a: 'years', b: 'destroyed', when: f => typeof f.years === 'number' && f.destroyed === 'no',
    ask: 'It is kept for a set time but not destroyed afterwards. Is that intended?' },
  { id: 'forever-destroyed', a: 'years', b: 'destroyed',
    when: f => f.years === 'permanent' && f.destroyed === 'yes',
    ask: 'It is kept permanently, and also destroyed. Which is right?' }
];

// Checked at source. It is the only thing in the app that cites law.
const H1_RULE = 'Kept under three years. Drugs Rules, rule 65 (G.S.R. 588(E), 2013): Schedule H1 register records ' +
  'are maintained for three years.';
const HIDDEN = 'A number or ID was spoken and hidden. Record the kind of data, not the number.';

// Things to go and look at, most serious first.
const TODOS = [
  { id: 'h1-years', when: (f, record) => record.id === 'h1' && typeof f.years === 'number' && f.years < 3,
    text: H1_RULE },
  { id: 'agreement', when: f => f.outside === 'yes' && f.agreement === 'no',
    text: 'It goes outside the hospital without a written agreement.' },
  { id: 'agreement-unknown', when: f => f.outside === 'yes' && !f.agreement,
    text: 'It goes outside the hospital. Check whether there is a written agreement.' },
  { id: 'phone', when: f => f.whatsapp === 'yes' || f.places?.includes('phone'),
    text: 'Copies sit on phones. Find out whose phones, and who still holds a copy.' },
  { id: 'unlocked', when: f => f.locked === 'no', text: 'Not locked or behind a password. Check who can reach it.' },
  { id: 'computer', when: f => f.places?.includes('computer') && f.named !== 'yes',
    text: 'On a computer without named access. Check logins and shared passwords.' },
  { id: 'holder', when: f => f.places?.includes('outside'),
    text: 'Kept in the cloud or with someone outside. Check who holds it and whether you can get it back.' },
  { id: 'forever', when: f => f.years === 'permanent', text: 'Kept permanently. Check whether that is needed.' }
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
      return { id: question.id, record: question.record, field: question.field, why };
    });
}

// The Walk through sheet: the same warnings as before, from yes or no answers and the H1 period.
function walkTodos(interview) {
  const todos = [];
  const add = (rank, id, question, text) => todos.push({ rank, id, record: question.record, text });
  for (const question of questionsFor(interview)) {
    const answer = interview.answers[question.id];
    if (!answer) continue;
    if (hasRedaction(answer.text || '')) add(9, 'number', question, HIDDEN);
    if (answer.status !== 'answered') continue;
    if (question.id === 'H1') {
      const periods = periodsIn(answer.text);
      if (!periods.length) add(1, 'h1-none', question, 'No period was heard. Ask for the number of years.');
      else if (periods.length > 1) add(1, 'h1-many', question, 'More than one period was said. Confirm which applies.');
      else if (periods[0] < 3) add(0, 'h1-years', question, H1_RULE);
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
      todos.push({ id: rule.id, record: record.name, text: rule.text, rank: TODOS.indexOf(rule) });
    }
    if (questions.some(question => hasRedaction(interview.answers[question.id]?.text || ''))) {
      todos.push({ id: 'number', record: record.name, rank: TODOS.length, text: HIDDEN });
    }
  }
  return { mismatches, todos };
}

export function checkInterview(interview) {
  const found = sheetOf(interview) === 'walk' ? { mismatches: [], todos: walkTodos(interview) } : auditFindings(interview);
  found.todos.sort((a, b) => a.rank - b.rank);
  return { ...found, unknowns: unknownsOf(interview) };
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
  if (sheetOf(interview) === 'walk') return { records: [], places: [], links: [] };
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

export function createCsv(interview) {
  const walk = sheetOf(interview) === 'walk';
  const who = [interview.hospital, interview.respondent, departments[interview.department],
    languages[interview.language].english];
  const start = ['Hospital', 'Respondent', 'Department', 'Interview language'];
  const end = [packVersion + (walk ? ', Walk through' : ', Audit'), draftScope];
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
