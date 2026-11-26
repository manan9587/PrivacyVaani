import assert from 'node:assert/strict';
import { test } from 'node:test';
import { departments, languages, pack, speechCommand } from './site/pack.mjs';
import {
  createCsv, newInterview, progressOf, questionsFor, readInterviews, recordAnswer, registerFor, saveInterview
} from './site/model.mjs';

const sessionFor = (department, language) => newInterview({
  hospital: 'Seva Demo Hospital', respondent: 'Demo Pharmacist', department, language
});

test('16 starters across five departments with all four language paths', () => {
  assert.equal(pack.length, 16);
  assert.equal(new Set(pack.map(question => question.id)).size, 16);
  for (const department of Object.keys(departments)) {
    for (const language of Object.keys(languages)) {
      const interview = sessionFor(department, language);
      const starters = questionsFor(interview);
      assert.ok(starters.length >= 3);
      for (const starter of starters) {
        assert.ok(starter.prompts[language]);
        const answer = starter.type === 'yes-no' ? { choice: 'yes' } : { text: 'Example answer' };
        recordAnswer(interview, starter, { status: 'answered', ...answer });
        for (const followup of questionsFor(interview).filter(question => question.parent === starter.id)) {
          assert.ok(followup.prompts[language]);
          assert.equal(followup.record, starter.record);
          recordAnswer(interview, followup, { status: 'answered', text: 'Example follow-up' });
        }
      }
      assert.equal(progressOf(interview).pending, 0);
    }
  }
});

test('changing WhatsApp use from yes to no removes the obsolete follow-up', () => {
  const interview = sessionFor('pharmacy', 'gu');
  const question = pack.find(item => item.id === 'H4');
  for (const answer of [{ status: 'answered', choice: 'no' }, { status: 'unsure' }, { status: 'skipped' }]) {
    recordAnswer(interview, question, answer);
    assert.ok(!questionsFor(interview).some(item => item.id === 'H4a'));
  }
  recordAnswer(interview, question, { status: 'answered', choice: 'yes' });
  const followup = questionsFor(interview).find(item => item.id === 'H4a');
  assert.ok(followup);
  recordAnswer(interview, followup, { status: 'answered', text: 'Work phone' });
  recordAnswer(interview, question, { status: 'answered', choice: 'no' });
  assert.ok(!interview.answers.H4a);
  assert.ok(!registerFor(interview).flatMap(row => row.items).some(item => item.id === 'H4a'));
});

test('local checkpoint restores an unfinished answer and position', () => {
  const interview = sessionFor('pharmacy', 'gu');
  const backing = new Map();
  const storage = { getItem: key => backing.get(key), setItem: (key, value) => backing.set(key, value) };
  interview.current = 'H1';
  interview.drafts.H1 = { text: '3 વર્ષ' };
  saveInterview(interview, storage);
  const [restored] = readInterviews(storage);
  assert.equal(restored.current, 'H1');
  assert.equal(restored.drafts.H1.text, '3 વર્ષ');
});

test('CSV includes multilingual answers, unanswered gaps and discovery framing', () => {
  const interview = sessionFor('pharmacy', 'gu');
  recordAnswer(interview, pack[0], { status: 'answered', text: '3 વર્ષ' });
  const csv = createCsv(interview);
  assert.match(csv, /3 વર્ષ/);
  assert.match(csv, /"H1a"/);
  assert.match(csv, /Unanswered/);
  assert.match(csv, /For discovery and review only/);
});

test('spoken command matcher accepts local phrases and ignores ordinary sentences', () => {
  assert.equal(speechCommand('હા.'), 'yes');
  assert.equal(speechCommand('उत्तर सेव करा'), 'save');
  assert.equal(speechCommand('ಗೊತ್ತಿಲ್ಲ'), 'unsure');
  assert.equal(speechCommand('No problem, we do share'), undefined);
});
