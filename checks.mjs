// node --test checks.mjs   (Node 20 or newer; the server checks also need Python 3)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import {
  answerLabels, departments, languages, options, pack, records, spokenLines, unitLabels, voiceHelp
} from './site/pack.mjs';
import { walkPack } from './site/walk.mjs';
import { canSpeak, ownQuestions, ownTemplate, readSheet, SAMPLE_LISTS, whyOff } from './site/own.mjs';
import {
  newInterview, progressOf, questionsFor, readInterviews, recordAnswer, redactIdentifiers, registerFor,
  removeInterview, saveInterview
} from './site/model.mjs';
import {
  actionsFor, checkInterview, createActionCsv, createCsv, mapFrom, recordTable, roleLabel, ROLES, setAction
} from './site/check.mjs';
import {
  commandIn, hasDone, interpret, isBare, periodsIn, pickedValues, stripDone, yearsValue, ynDetail
} from './site/voice.mjs';

const sessionFor = (department, language = 'en') => newInterview({
  hospital: 'Seva Demo Hospital', respondent: 'Demo Pharmacist', department, language
});
const question = id => pack.flatMap(item => [item, ...Object.values(item.followups).flat()]).find(item => item.id === id);

// Answer by value, the way the screen stores it: 'yes', a number, or a list.
function give(interview, id, value, text = '') {
  const asked = question(id);
  recordAnswer(interview, asked, asked.type === 'yes-no'
    ? { status: 'answered', choice: value, text } : { status: 'answered', choice: '', value, text });
}

test('every record is asked the same eight questions, in all five languages', () => {
  assert.equal(records.length, 9);
  assert.equal(pack.length, 72);
  assert.equal(new Set(pack.map(item => item.id)).size, 72);
  assert.deepEqual(Object.keys(languages), ['en', 'gu', 'hi', 'mr', 'kn']);
  for (const department of Object.keys(departments)) {
    const interview = sessionFor(department);
    const asked = questionsFor(interview);
    assert.equal(asked.length, 8 * records.filter(item => item.department === department).length);
    for (const item of asked) {
      for (const language of Object.keys(languages)) assert.ok(item.prompts[language], item.id + ' ' + language);
    }
  }
  for (const choices of Object.values(options)) {
    for (const choice of choices) {
      for (const language of Object.keys(languages)) assert.ok(choice.label[language], choice.id + ' ' + language);
    }
  }
});

test('every spoken line exists in every language and has a safe file name', () => {
  const keys = Object.keys(spokenLines('en'));
  assert.equal(keys.length, 6 + 4 + records.length + 8 + 22); // fixed lines, retries, Audit, Walk through
  for (const key of keys) assert.match(key, /^[\w-]+$/);
  for (const language of Object.keys(languages)) {
    const lines = spokenLines(language);
    assert.deepEqual(Object.keys(lines), keys);
    for (const key of keys) assert.ok(lines[key]?.trim(), language + ' ' + key);
  }
});

test('the agreement question appears only when something goes outside, and goes away again', () => {
  const interview = sessionFor('pharmacy', 'gu');
  const has = () => questionsFor(interview).some(item => item.id === 'rx-agreement');
  give(interview, 'rx-outside', 'no');
  assert.ok(!has());
  give(interview, 'rx-outside', 'yes');
  assert.ok(has());
  give(interview, 'rx-agreement', 'no');
  give(interview, 'rx-outside', 'no');
  assert.ok(!has());
  assert.ok(!interview.answers['rx-agreement']);
  assert.equal(progressOf(interview).starters, 16);
});

test('local checkpoint restores an unfinished answer and position', () => {
  const interview = sessionFor('pharmacy', 'gu');
  const backing = new Map();
  const storage = { getItem: key => backing.get(key), setItem: (key, value) => backing.set(key, value) };
  interview.current = 'h1-years';
  interview.drafts['h1-years'] = { text: '3 વર્ષ', choice: 3 };
  saveInterview(interview, storage);
  const [restored] = readInterviews(storage);
  assert.equal(restored.current, 'h1-years');
  assert.equal(restored.drafts['h1-years'].choice, 3);
});

test('yes, no and unsure are understood from natural phrases', () => {
  const cases = {
    'હા': 'yes', 'હા, આવે છે': 'yes', 'ના, નથી મોકલતા': 'no', 'મને નથી ખબર, પૂછવું પડશે': 'unsure',
    'हाँ, भेजते हैं': 'yes', 'नहीं भेजते': 'no', 'पता नहीं': 'unsure', 'होय, पाठवतो': 'yes', 'नाही': 'no',
    'ಹೌದು': 'yes', 'ಇಲ್ಲ': 'no', 'ಕಳುಹಿಸುವುದಿಲ್ಲ': 'no', 'Yes, we do': 'yes', 'No, never': 'no',
    'we do not share': 'no', 'Not sure, need to check': 'unsure', 'sometimes on the work phone': 'yes'
  };
  for (const [said, expected] of Object.entries(cases)) assert.equal(ynDetail(said).value, expected, said);
  assert.equal(ynDetail('work phone').value, null);
});

test('a long yes or no answer: the opening word decides, a muddle is asked again', () => {
  const cases = {
    'Yes they come on WhatsApp all the time, but we do not save the photo for long': 'yes',
    'Yes it comes on WhatsApp, maybe the nurse also gets it sometimes': 'yes',
    'We do not use WhatsApp': 'no',
    'We don’t send anything like that': 'no',
    'no no, we never send, only the file goes': 'no',
    'હા, વોટ્સએપ પર આવે છે પણ save નથી કરતા': 'yes',
    'ના, અમે નથી મોકલતા': 'no',
    'See what happens is the relative sends a photo on the phone of whoever is on duty': null,
    'not really, but sometimes yes': null,
    'હા... ના ના': null,
    'yes, sorry, no': null
  };
  for (const [said, expected] of Object.entries(cases)) assert.equal(ynDetail(said).value, expected, said);
});

test('polite and set phrases from the language review are read the right way', () => {
  const cases = {
    'जी नहीं': 'no', 'नहीं जी': 'no', 'जी ना': 'no', 'ના જી': 'no', 'नाही हो': 'no', 'બિલકુલ નહીં': 'no',
    'अजिबात नाही': 'no', 'जी नहीं, हम नहीं रखते': 'no', 'हाँ जी': 'yes', 'जी हाँ': 'yes', 'હા જી': 'yes',
    'हो ना': 'yes', 'हो हो': 'yes', 'जी, हम भेजते हैं': 'yes', 'जी': 'yes', 'दोनों': 'yes', 'બંને': 'yes',
    'दोन्ही': 'yes', 'both': 'yes', 'दोनों नहीं': null
  };
  for (const [said, expected] of Object.entries(cases)) assert.equal(ynDetail(said).value, expected, said);
});

test('"that is wrong" is a rejection, while a plain no stays an answer', () => {
  for (const said of ['ऐसा नहीं कहा', 'मी तसं म्हटलं नाही', 'મેં એવું નહોતું કહ્યું', 'wrong', 'ખોટું']) {
    assert.ok(isBare(said, 'reject') && !isBare(said, 'no'), said);
  }
  for (const said of ['no', 'ના', 'नहीं', 'जी नहीं']) assert.ok(isBare(said, 'no'), said);
});

test('the longest name wins, and the added words are picked up', () => {
  for (const said of ['દવાનું નામ', 'दवा का नाम', 'औषधाचं नाव', 'only the drug name']) {
    assert.deepEqual(pickedValues(said, options.details), ['medical'], said);
  }
  assert.deepEqual(pickedValues('दवा का नाम और मरीज़ का नाम', options.details), ['contact', 'medical']);
  assert.deepEqual(pickedValues('કબાટમાં અને લેપટોપમાં', options.places), ['file', 'computer']);
  assert.deepEqual(pickedValues('लॉकर में, और गूगल ड्राइव पर', options.places), ['file', 'outside']);
  assert.deepEqual(pickedValues('वॉर्डच्या फोनवर', options.places), ['phone']);
  assert.deepEqual(commandIn('अगला सवाल'), 'skip');
  assert.ok(hasDone('अलमारी में रखते हैं, बस इतना ही'));
  assert.equal(stripDone('अलमारी में रखते हैं, बस इतना ही'), 'अलमारी में रखते हैं');
});

test('every word the app shows or asks for is understood when said back, in all five languages', () => {
  for (const lang of Object.keys(languages)) {
    const [yes, no, unsure, skip] = answerLabels[lang];
    assert.deepEqual([ynDetail(yes).value, ynDetail(no).value, ynDetail(unsure).value, commandIn(skip)],
      ['yes', 'no', 'unsure', 'skip'], lang);
    for (const [set, choices] of Object.entries(options)) {
      for (const choice of choices) assert.deepEqual(pickedValues(choice.label[lang], choices), [choice.id], choice.label[lang]);
      const offered = pickedValues(spokenLines(lang)['say-' + set], choices);
      assert.deepEqual(offered, choices.map(choice => choice.id), 'offered again, ' + lang + ' ' + set);
    }
    assert.equal(yearsValue('3 ' + unitLabels.years[lang]), 3, lang);
    assert.equal(yearsValue(unitLabels.permanent[lang]), 'permanent', lang);
    for (const [, word] of voiceHelp[lang].matchAll(/“([^”]+)”/g)) {
      assert.ok(commandIn(word) || isBare(word, 'reject'), lang + ' ' + word);
    }
  }
});

test('"not only" denies nothing, and an invisible joiner does not hide a word', () => {
  assert.notEqual(ynDetail('ಬರೀ ಬೀಗ ಮಾತ್ರ ಅಲ್ಲ, password ಕೂಡ ಇದೆ').value, 'no'); // no word for yes: asked again
  assert.equal(ynDetail('ಅಲ್ಲ').value, 'no');
  assert.equal(ynDetail('ನನಗೆ ಗೊತ್ತಿಲ್ಲ').value, 'unsure');
  assert.deepEqual(pickedValues('ಲ್ಯಾಪ್ಟಾಪ್', options.places), ['computer']);
  assert.deepEqual(pickedValues('ಲ್ಯಾಪ್‌ಟಾಪ್', options.places), ['computer']);
});

test('years: exactly one period, otherwise ask again', () => {
  const cases = [
    ['I have been working here for ten years and the register we keep for two years', null],
    ['Earlier we kept it five years but after the new software we keep it only one year', null],
    ['we keep it for three years from the last entry', 3],
    ['we keep it for two years and after two years we delete that', 2],
    ['two', 2], ['5', 5], ['ત્રણ વર્ષ રાખીએ છીએ', 3], ['दो साल', 2], ['six months', 0.5], ['a year', 1],
    ['two to three years', null], ['we never delete them', 'permanent'], ['it depends on the file', null],
    ['to be kept in the cupboard', null]
  ];
  for (const [said, expected] of cases) assert.equal(yearsValue(said), expected, said);
  assert.deepEqual(periodsIn('five years, then one year'), [5, 1]);
  assert.deepEqual(periodsIn('पाच वर्षं'), [5]);
  assert.deepEqual(periodsIn('૨ વરસ'), [2]);
});

test('places and details are picked out of a long story, skipping what is denied', () => {
  const places = said => pickedValues(said, options.places);
  assert.deepEqual(places('Paper stays in the file, and the scan goes to the computer'), ['file', 'computer']);
  assert.deepEqual(places('after two years we delete that from the computer, the file stays in the cupboard'),
    ['file', 'computer']);
  assert.deepEqual(places('we do not keep it on the computer, only in the cupboard'), ['file']);
  assert.deepEqual(places('ફાઇલ કબાટમાં રહે છે અને scan કમ્પ્યુટરમાં'), ['file', 'computer']);
  assert.deepEqual(places('the compounder keeps a photo on his phone'), ['phone']);
  assert.deepEqual(places('see in our hospital we are very careful, my senior taught me, everything goes in the almirah only'),
    ['file']);
  assert.deepEqual(places('no, only in the record room'), ['room']);
  assert.deepEqual(places('not only the cupboard but also a pen drive'), ['file', 'computer']);
  assert.deepEqual(places('the outside lab reports stay in a folder'), ['file']);
  assert.deepEqual(places('it goes with the other papers'), ['file']);
  assert.deepEqual(places('it depends who is on duty'), []);
  assert.deepEqual(pickedValues('name, age, phone number and the medicines given', options.details),
    ['contact', 'medical']);
  assert.deepEqual(pickedValues('દર્દીનું નામ અને આધાર', options.details), ['contact', 'idnumber']);
});

test('what was said becomes the value the question asks for', () => {
  assert.deepEqual(interpret(question('rx-places'), 'in the cupboard, bas'),
    { kind: 'answer', text: 'in the cupboard', choice: '', value: ['file'] });
  assert.equal(interpret(question('h1-years'), 'three years').value, 3);
  assert.equal(interpret(question('rx-whatsapp'), 'yes, on the work phone').choice, 'yes');
  assert.equal(interpret(question('h1-years'), 'I have to check').kind, 'notUnderstood');
  assert.equal(interpret(question('h1-years'), 'not sure').kind, 'unsure');
  assert.equal(interpret(question('rx-places'), 'skip').kind, 'skip');
  // "delete" inside an answer is part of the answer, never an instruction to throw it away
  assert.equal(interpret(question('rx-places'), 'after two years we delete that from the computer').kind, 'answer');
});

test('commands are obeyed only when they are the whole utterance', () => {
  assert.equal(commandIn('આગળ.'), 'skip');
  assert.equal(commandIn('उत्तर सेव करा'), 'save');
  assert.equal(commandIn('repeat question'), 'repeat');
  assert.equal(commandIn('એક મિનિટ'), 'pause');
  assert.equal(commandIn('we keep it in the back room'), undefined);
  assert.ok(isBare('नहीं।', 'reject'));
  assert.ok(!isBare('नहीं भेजते', 'reject'));
});

test('the done word closes an answer without becoming part of it', () => {
  assert.ok(hasDone('અલમારીમાં રાખીએ છીએ, બસ.'));
  assert.equal(stripDone('અલમારીમાં રાખીએ છીએ, બસ.'), 'અલમારીમાં રાખીએ છીએ');
  assert.equal(stripDone('in the record room, that\'s all'), 'in the record room');
  assert.ok(!hasDone('basket of files'));
});

test('numbers and IDs are hidden, in Latin or Indian digits', () => {
  assert.equal(redactIdentifiers('Aadhaar 1234 5678 9012'), 'Aadhaar [ID redacted]');
  assert.equal(redactIdentifiers('call 98765 43210'), 'call [phone redacted]');
  assert.equal(redactIdentifiers('ફોન ૯૮૭૬૫૪૩૨૧૦'), 'ફોન [phone redacted]');
  assert.equal(redactIdentifiers('ABHA 12-3456-7890-1234'), 'ABHA [ID redacted]');
  assert.equal(redactIdentifiers('ABCDE1234F and a@b.com'), '[PAN redacted] and [email redacted]');
  assert.equal(redactIdentifiers('kept 3 years from 2024'), 'kept 3 years from 2024');
  assert.equal(redactIdentifiers('૩ વર્ષ'), '૩ વર્ષ');
});

test('the answers list shows values and words, and judges nothing', () => {
  const interview = sessionFor('pharmacy');
  give(interview, 'h1-years', 2, 'we keep it two years');
  give(interview, 'h1-places', ['file', 'computer'], 'cupboard and computer');
  const [register] = registerFor(interview);
  const years = register.items.find(item => item.id === 'h1-years');
  assert.deepEqual([years.response, years.words, years.status], ['2 years', 'we keep it two years', 'Answered']);
  assert.equal(register.items.find(item => item.id === 'h1-places').response, 'File or cupboard, Computer');
  assert.ok(register.items.every(item => !('flag' in item)));
});

const keys = interview => checkInterview(interview).mismatches.map(item => item.key);

test('answers that cannot easily both be true are found, from the fixed values only', () => {
  const interview = sessionFor('pharmacy');
  give(interview, 'rx-named', 'yes');
  give(interview, 'rx-locked', 'no');
  give(interview, 'rx-whatsapp', 'yes');
  give(interview, 'rx-places', ['outside']);
  give(interview, 'rx-outside', 'no');
  give(interview, 'rx-years', 3);
  give(interview, 'rx-destroyed', 'no');
  give(interview, 'h1-years', 'permanent');
  give(interview, 'h1-destroyed', 'yes');
  assert.deepEqual(keys(interview).sort(), [
    'h1:forever-destroyed', 'rx:named-unlocked', 'rx:named-whatsapp', 'rx:outside-places', 'rx:years-destroyed'
  ]);
  const [card] = checkInterview(interview).mismatches.filter(item => item.key === 'rx:named-unlocked');
  assert.deepEqual(card.answers.map(side => side.value), ['Yes', 'No']);
});

test('a mismatch goes when an answer is changed, and "both are right" holds only while they stay the same', () => {
  const interview = sessionFor('pharmacy');
  give(interview, 'rx-years', 3);
  give(interview, 'rx-destroyed', 'no');
  const [card] = checkInterview(interview).mismatches;
  interview.confirmed[card.key] = card.signature;
  assert.equal(checkInterview(interview).mismatches[0].confirmed, true);
  give(interview, 'rx-years', 5);
  assert.equal(checkInterview(interview).mismatches[0].confirmed, false);
  give(interview, 'rx-destroyed', 'yes');
  assert.deepEqual(keys(interview), []);
});

test('nothing is flagged for unanswered or unsure questions; they are listed as unknown', () => {
  const interview = sessionFor('pharmacy');
  recordAnswer(interview, question('rx-named'), { status: 'unsure', choice: '', text: 'I have to ask' });
  recordAnswer(interview, question('rx-locked'), { status: 'skipped', choice: '', text: '' });
  const result = checkInterview(interview);
  assert.deepEqual([result.mismatches, result.todos], [[], []]);
  assert.equal(result.unknowns.length, 16);
  assert.equal(result.unknowns.find(item => item.id === 'rx-named').why, 'Not sure');
  assert.equal(result.unknowns.find(item => item.id === 'rx-locked').why, 'Skipped');
});

test('what to look at comes out most serious first, and only the H1 period cites law', () => {
  const interview = sessionFor('pharmacy');
  give(interview, 'rx-whatsapp', 'yes');
  give(interview, 'rx-outside', 'yes');
  give(interview, 'rx-agreement', 'no');
  give(interview, 'h1-years', 2);
  give(interview, 'h1-places', ['computer'], 'my number is 9876543210');
  const { todos } = checkInterview(interview);
  assert.deepEqual(todos.map(item => item.id), ['h1-years', 'agreement', 'phone', 'backup', 'number']);
  assert.match(todos[0].text, /rule 65/);
  assert.ok(todos.slice(1).every(item => !/rule|Act|illegal/.test(item.text)));
  give(interview, 'h1-years', 3);
  assert.ok(!checkInterview(interview).todos.some(item => item.id === 'h1-years'));
});

test('the record table, picture and CSV come from the same values', () => {
  const interview = sessionFor('pharmacy', 'gu');
  give(interview, 'rx-places', ['file', 'phone'], 'ફાઇલ અને ફોન');
  give(interview, 'rx-whatsapp', 'yes', 'હા');
  give(interview, 'rx-outside', 'no');
  give(interview, 'rx-years', 0.5);
  const rx = recordTable(interview).find(row => row.id === 'rx');
  assert.deepEqual([rx.cells.places, rx.cells.whatsapp, rx.cells.years, rx.cells.agreement, rx.cells.locked],
    ['File or cupboard, Phone', 'Yes', '6 months', 'Not needed', 'Unknown']);
  const picture = mapFrom(interview);
  assert.deepEqual(picture.places.map(place => place.id), ['file', 'phone', 'whatsapp']);
  assert.deepEqual(picture.links.map(link => link.risk), ['ok', 'watch', 'high']);
  assert.equal(picture.links[0].words, 'ફાઇલ અને ફોન');
  const csv = createCsv(interview);
  assert.ok(csv.startsWith('﻿"Hospital"'));
  assert.match(csv, /ફાઇલ અને ફોન/);
  assert.match(csv, /"Answers that do not agree"/);
  assert.match(csv, /For discovery and review only/);
  assert.equal(csv.trim().split('\r\n').length, 3);
});

// ---- the Walk through sheet ----

const walkFor = department => ({ ...sessionFor(department), sheet: 'walk' });
const say = (interview, id, text, choice = '') => {
  const asked = questionsFor(interview).find(item => item.id === id);
  recordAnswer(interview, asked, { status: 'answered', choice, text });
};

test('the Walk through sheet keeps its 16 questions, follow ups and recorded wording', () => {
  assert.equal(walkPack.length, 16);
  const interview = walkFor('pharmacy');
  assert.deepEqual(questionsFor(interview).map(item => item.id), ['H1', 'H2', 'H3', 'H4']);
  say(interview, 'H1', 'two years');
  say(interview, 'H4', 'yes', 'yes');
  assert.deepEqual(questionsFor(interview).map(item => item.id), ['H1', 'H1a', 'H2', 'H3', 'H4', 'H4a']);
  const manifest = JSON.parse(readFileSync(new URL('./site/audio/manifest.json', import.meta.url), 'utf8'));
  for (const item of walkPack) assert.equal(manifest.en[item.line], item.prompts.en, item.id);
});

test('an open answer is kept as said; "delete" inside it does not throw it away', () => {
  const [first] = walkPack;
  assert.deepEqual(interpret(first, 'two years and after that we delete that'),
    { kind: 'answer', text: 'two years and after that we delete that', choice: '' });
  assert.equal(interpret(first, 'not sure').kind, 'unsure');
});

test('Walk through is not checked for mismatches, but keeps its warnings and its own CSV', () => {
  const interview = walkFor('pharmacy');
  say(interview, 'H1', 'we keep it for two years');
  say(interview, 'H2', 'in the cupboard, my number is 9876543210');
  say(interview, 'H4', 'yes, on the work phone', 'yes');
  const { mismatches, todos, unknowns } = checkInterview(interview);
  assert.deepEqual(mismatches, []);
  assert.deepEqual(todos.map(item => item.id), ['h1-years', 'phone', 'number']);
  assert.deepEqual(unknowns.map(item => item.id), ['H1a', 'H3', 'H4a']);
  assert.deepEqual(mapFrom(interview).links, []);
  const csv = createCsv(interview);
  assert.match(csv, /we keep it for two years/);
  assert.match(csv, /"Question asked"/);
  assert.match(csv, /\[phone redacted\]/);
  assert.equal(csv.trim().split('\r\n').length, 1 + 6);
  say(interview, 'H1', 'five years earlier, now one year');
  assert.equal(checkInterview(interview).todos[0].id, 'h1-many');
});

// ---- wording a strict reviewer found read the wrong way ----

test('when the words could mean either thing it asks again, and never records the opposite', () => {
  for (const said of ['We never leave it unlocked', 'It is never left open, it stays locked', 'no no it is locked']) {
    assert.notEqual(ynDetail(said).value, 'no', said);
  }
  for (const said of ['No problem, it is always locked', 'No doubt, it is locked', 'It is locked', 'Of course', 'Sure',
    'बिल्कुल', 'ચોક્કસ']) assert.equal(ynDetail(said).value, 'yes', said);
  for (const said of ["It isn't locked", 'No, the cupboard stays open during the day']) {
    assert.equal(ynDetail(said).value, 'no', said);
  }
  assert.equal(ynDetail('definitely not').value, 'no');
  assert.equal(ynDetail('I am not sure').value, 'unsure');
});

test('years: compounds and short spans are read; dates, limits and denials are asked again', () => {
  const read = [['twenty five years', 25], ['thirty five years', 35], ['forty years', 40], ['one and a half years', 1.5],
    ['half a year', 0.5], ['पंद्रह साल', 15], ['બીસ', null], ['પચ્ચીસ વર્ષ', 25], ['कम से कम तीन साल', 3], ['90 days', 90 / 365],
    ['6 weeks', 6 / 52]];
  for (const [said, years] of read) assert.equal(yearsValue(said), years, said);
  for (const said of ['from 2019', 'since 2019', 'not permanently', 'we do not keep it permanently',
    'less than three years', 'not even three years', 'between 3 and 5 years', 'तीन साल से कम']) {
    assert.equal(yearsValue(said), null, said);
  }
});

test('what is denied, or is only the name of the record, is not recorded as a place or detail', () => {
  for (const said of ['Neither on the phone nor on the computer, only in the cupboard',
    'None of it is on the computer, it stays in the cupboard', "it isn't on the computer, it is in the cupboard"]) {
    assert.deepEqual(pickedValues(said, options.places), ['file'], said);
  }
  assert.deepEqual(pickedValues('patient files are on the computer', options.places), ['computer']);
  assert.deepEqual(pickedValues('claim papers are only on the computer', options.places), ['computer']);
  assert.deepEqual(pickedValues('In the bill we write only the name and address', options.details), ['contact']);
});

test('many ways of saying "that is wrong", and numbers written with commas, dots or brackets are hidden', () => {
  for (const said of ['nope', 'no no', 'no, that is wrong', 'that’s not right', 'that is wrong']) {
    assert.ok(isBare(said, 'reject'), said);
  }
  for (const said of ['98765, 43210', '98765.43210', '98765 - 43210', '(98765) 43210', '1234, 5678, 9012',
    '1234/5678/9012', 'ABCDE 1234 F']) assert.match(redactIdentifiers(said), /redacted/, said);
  for (const said of ['2019 2020 2021', 'after 2019 I joined', 'kept 3 years from 2024']) {
    assert.equal(redactIdentifiers(said), said);
  }
  assert.equal(stripDone('in the cupboard, that’s all'), 'in the cupboard');
});

// ---- the action list ----

const rowFor = (interview, key) => actionsFor(interview).find(row => row.key === key);

test('the action list has what is still to settle, what to look at and one row per record with unknowns', () => {
  const interview = sessionFor('pharmacy');
  give(interview, 'h1-years', 2);
  give(interview, 'rx-named', 'yes');
  give(interview, 'rx-locked', 'no');
  const rows = actionsFor(interview);
  assert.deepEqual(rows.map(row => row.key), [
    'disagree:rx:named-unlocked', 'check:Schedule H1 register:h1-years', 'check:Prescriptions:unlocked',
    'find:Schedule H1 register', 'find:Prescriptions'
  ]);
  assert.match(rows[0].text, /^Check these two answers\. It is not locked/);
  assert.match(rows.at(-1).text, /^Find out: Patient details, Where kept,/);
  assert.ok(rows.every(row => row.who === '' && row.status === 'open' && !row.due && !row.note));
  assert.equal(roleLabel(interview, ''), 'Pharmacy lead (suggested)');
  assert.equal(roleLabel(interview, 'pharmacy'), 'Pharmacy lead');
  assert.equal(roleLabel(sessionFor('records'), ''), 'Medical records lead (suggested)');
  for (const department of Object.keys(departments)) assert.ok(ROLES[department], department);
  assert.ok(!Object.values(ROLES).some(role => /DPO|officer/i.test(role)));

  const card = checkInterview(interview).mismatches[0];
  interview.confirmed[card.key] = card.signature;
  assert.ok(!rowFor(interview, 'disagree:rx:named-unlocked'), '"Both are right" settles it');
});

test('what the person sets is kept, but "Resolved" falls back to open when the answer behind it changes', () => {
  const interview = sessionFor('pharmacy');
  const key = 'check:Schedule H1 register:h1-years';
  give(interview, 'h1-years', 2);
  setAction(interview, rowFor(interview, key), 'who', 'privacy');
  setAction(interview, rowFor(interview, key), 'status', 'resolved');
  setAction(interview, rowFor(interview, key), 'due', '2099-12-15'); // far ahead, so this test does not age
  setAction(interview, rowFor(interview, key), 'note', 'ring me on 98765 43210');
  const kept = rowFor(interview, key);
  assert.deepEqual([kept.who, kept.status, kept.due, kept.note],
    ['privacy', 'resolved', '2099-12-15', 'ring me on [phone redacted]']);

  give(interview, 'rx-locked', 'yes'); // an answer that has nothing to do with it
  assert.equal(rowFor(interview, key).status, 'resolved');
  give(interview, 'h1-years', 1);
  const reopened = rowFor(interview, key);
  assert.deepEqual([reopened.who, reopened.status, reopened.due], ['privacy', 'open', '2099-12-15']);
  // choosing a person afterwards must not bring the old "Resolved" back
  setAction(interview, reopened, 'who', 'admin');
  assert.equal(rowFor(interview, key).status, 'open');
  give(interview, 'h1-years', 5);
  assert.ok(!rowFor(interview, key));
});

test('the action list downloads on its own, with the suggestion marked and formulas made harmless', () => {
  const interview = sessionFor('pharmacy');
  give(interview, 'rx-whatsapp', 'yes');
  give(interview, 'h1-years', 2);
  setAction(interview, rowFor(interview, 'check:Prescriptions:phone'), 'note', '=HYPERLINK("x")');
  setAction(interview, rowFor(interview, 'check:Prescriptions:phone'), 'status', 'checking');
  const lines = createActionCsv(interview).trim().split('\r\n');
  assert.equal(lines.length, 1 + actionsFor(interview).length);
  assert.match(lines[0], /"What to check","Who","Status","Check by","Note"/);
  const phone = lines.find(line => line.includes('It goes through phones'));
  assert.match(phone, /"Pharmacy lead \(suggested\)","Checking","","'=HYPERLINK\(""x""\)"/);
  assert.ok(!createCsv(interview).includes('HYPERLINK'), 'the record download is unchanged');
});

test('on Walk through the same warning from two answers is one action', () => {
  const interview = walkFor('pharmacy');
  say(interview, 'H1', 'three years, my number is 9876543210');
  say(interview, 'H2', 'in the cupboard, call 9876543210');
  const rows = actionsFor(interview);
  assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
  assert.equal(rows.filter(row => row.key === 'check:Schedule H1 register:number').length, 1);
  setAction(interview, rowFor(interview, 'check:Schedule H1 register:number'), 'status', 'resolved');
  assert.equal(rowFor(interview, 'check:Schedule H1 register:number').status, 'resolved');
  assert.match(createActionCsv(interview), /"Walk through"/);
});

// ---- the server ----

const python = process.platform === 'win32' ? 'python' : 'python3';

async function startServer(env) {
  const port = 18000 + Math.floor(Math.random() * 20000);
  const child = spawn(python, ['server.py'], {
    cwd: new URL('.', import.meta.url), env: { ...process.env, PORT: String(port), ...env }, stdio: 'ignore'
  });
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 100; i++) {
    try {
      await (await fetch(base + '/api/status')).text();
      return { base, stop: () => child.kill() };
    } catch {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  child.kill();
  throw new Error('server did not start');
}

const clip = (base, headers = {}, lang = 'gu-IN') => fetch(base + '/api/stt?lang=' + lang, {
  method: 'POST', headers: { 'Content-Type': 'audio/webm;codecs=opus', ...headers }, body: new Uint8Array([1, 2, 3, 4])
});

test('without a key the app starts and says so', async () => {
  const server = await startServer({ GEMINI_API_KEY: ' ' });
  try {
    assert.deepEqual(await (await fetch(server.base + '/api/status')).json(), { stt: false, message: 'key not set' });
    const reply = await clip(server.base);
    assert.equal(reply.status, 503);
    assert.equal((await reply.json()).error, 'key not set');
    const get = async path => {
      const response = await fetch(server.base + path);
      await response.arrayBuffer();
      return response;
    };
    assert.equal((await get('/')).status, 200);
    for (const file of ['/app.mjs', '/check.mjs', '/map.mjs']) {
      assert.match((await get(file)).headers.get('content-type'), /javascript/, file);
    }
    for (const hidden of ['/audio/', '/../server.py', '/.env']) assert.equal((await get(hidden)).status, 404, hidden);
  } finally {
    server.stop();
  }
});

test('with a key the clip goes to the speech service in the documented shape', async () => {
  const seen = [];
  const fake = createServer((request, response) => {
    let body = '';
    request.on('data', chunk => body += chunk);
    request.on('end', () => {
      seen.push({ url: request.url, key: request.headers['x-goog-api-key'], body: JSON.parse(body) });
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ત્રણ વર્ષ' }] }] }));
    });
  });
  await new Promise(resolve => fake.listen(0, '127.0.0.1', resolve));
  const server = await startServer({
    GEMINI_API_KEY: 'test-key', GEMINI_BASE_URL: 'http://127.0.0.1:' + fake.address().port + '/v1beta'
  });
  try {
    const reply = await clip(server.base);
    assert.deepEqual(await reply.json(), { text: 'ત્રણ વર્ષ' });
    assert.equal(seen[0].url, '/v1beta/interactions');
    assert.equal(seen[0].key, 'test-key');
    assert.equal(seen[0].body.model, 'gemini-3.5-transcribe');
    assert.deepEqual(seen[0].body.input, [{ type: 'audio', data: 'AQIDBA==', mime_type: 'audio/webm' }]);
    assert.deepEqual(seen[0].body.generation_config.transcription_config.language_codes, ['gu-IN']);
    const status = async (headers, lang) => {
      const response = await clip(server.base, headers, lang);
      await response.arrayBuffer();
      return response.status;
    };
    assert.equal(await status({ Origin: 'http://other.example' }), 403);
    assert.equal(await status({}, 'fr-FR'), 400);
    assert.equal(await status({ 'Content-Type': 'text/plain' }), 415);
  } finally {
    server.stop();
    fake.close();
  }
});

test('.env.example lists every setting, and copying it unchanged means key not set', async () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  const example = read('./.env.example');
  const used = [...read('./server.py').matchAll(/setting\("([A-Z_]+)"/g)].map(match => match[1]);
  assert.ok(used.length >= 6);
  for (const name of used) assert.match(example, new RegExp('^' + name + '=', 'm'), name);
  const copied = Object.fromEntries([...example.matchAll(/^([A-Z_]+)=(.*?)\s*$/gm)]
    .map(match => [match[1], match[2]]));
  delete copied.PORT; // startServer chooses a free port
  const server = await startServer(copied);
  try {
    assert.deepEqual(await (await fetch(server.base + '/api/status')).json(), { stt: false, message: 'key not set' });
  } finally {
    server.stop();
  }
});

test('a command is understood however the browser writes it, and only as the whole utterance', async () => {
  const { commandIn } = await import('./site/voice.mjs');
  const said = {
    skip: ['Skip.', 'skip it', 'स्किप', 'સ્કિપ', 'ಸ್ಕಿಪ್', 'आगे', 'આગળ'],
    repeat: ['Repeat.', 'say again', 'रिपीट', 'રિપીટ', 'ರಿಪೀಟ್', 'ફરી'],
    back: ['Back.', 'go back', 'बैक', 'બેક', 'बॅक', 'ಬ್ಯಾಕ್', 'पीछे'],
    pause: ['Pause.', 'paws', 'पॉज़', 'પોઝ', 'पॉझ', 'ಪಾಸ್', 'ನಿಲ್ಲಿ', 'ನಿಲ್ಲಿಸಿ', 'रुकिए', 'થોભો']
  };
  for (const [command, list] of Object.entries(said)) {
    for (const words of list) assert.equal(commandIn(words), command, words);
  }
  for (const words of ['we skip it on Sundays', 'it comes back to the record room', 'we pause the dose']) {
    assert.equal(commandIn(words), undefined, words);
  }
});

test('the spoken instructions name only words the app understands', async () => {
  const { commandIn, isBare } = await import('./site/voice.mjs');
  for (const language of Object.keys(languages)) {
    const quoted = [...spokenLines(language).welcome.matchAll(/“([^”]+)”/g)].map(match => match[1]);
    assert.equal(quoted.length, 5, language);
    const [wrong, ...commands] = quoted;
    assert.ok(isBare(wrong, 'reject') && !isBare(wrong, 'no'), language + ' ' + wrong);
    assert.deepEqual(commands.map(commandIn), ['skip', 'repeat', 'back', 'pause'], language);
  }
});

test('the instructions and the final check message are recorded in every language', () => {
  const manifest = JSON.parse(readFileSync(new URL('./site/audio/manifest.json', import.meta.url), 'utf8'));
  for (const language of Object.keys(languages)) {
    for (const key of ['welcome', 'final']) {
      assert.equal(manifest[language][key], spokenLines(language)[key], language + ' ' + key);
      const clip = readFileSync(new URL(`./site/audio/${language}/${key}.mp3`, import.meta.url));
      assert.ok(clip.length > 20000, language + ' ' + key);
    }
  }
});

test('every word of the spoken instructions has a time, in order', async () => {
  const { timings } = await import('./site/timings.mjs');
  for (const language of Object.keys(languages)) {
    const { text, starts } = timings[language];
    assert.equal(text, spokenLines(language).welcome, language + ': run tools/make_timings.py again');
    assert.equal(starts.length, text.split(/\s+/).length, language);
    assert.deepEqual(starts, [...starts].sort((a, b) => a - b), language);
    assert.ok(starts[0] < 2 && starts.at(-1) > 30, language);
  }
});

test('the correction word shown on screen throws an answer away in every language', async () => {
  const { wrongWords, voiceHelp } = await import('./site/pack.mjs');
  const { clean, isBare } = await import('./site/voice.mjs');
  for (const language of Object.keys(languages)) {
    const word = wrongWords[language];
    assert.ok(isBare(clean(word), 'reject'), language);
    assert.ok(!isBare(clean(word), 'no'), language + ': must not count as the answer to a yes or no question');
    assert.ok(voiceHelp[language].includes('“' + word + '”'), language);
  }
});

test('a sentence that describes the opposite is never recorded as yes', () => {
  // Each of these means no, or cannot be told. None has a word for yes.
  for (const said of ['खुला रहता है', 'अलमारी खुली रहती है', 'ખુલ્લું રહે છે', 'કબાટ ખુલ્લો હોય છે',
    'कोई भी देख सकता है', 'सब लोग देख सकते हैं', 'કોઈ પણ જોઈ શકે છે', 'બધા જોઈ શકે છે',
    'हम रखते हैं', 'रख लेते हैं', 'અમે રાખીએ છીએ', 'સ્ટોરમાં પડ્યું રહે છે', 'ತೆಗೆದು ಇಡುತ್ತೇವೆ',
    'बंद कर दिया है', 'બંધ કરી દીધું છે', 'आम्ही बंद केलं आहे', 'अंदर ही रहता है', 'અંદર જ રહે છે']) {
    assert.notEqual(ynDetail(said).value, 'yes', said);
  }
  for (const said of ['हाँ, ताला रहता है', 'હા, મોકલીએ છીએ', 'होय, पाठवतो']) assert.equal(ynDetail(said).value, 'yes', said);
});

test('two periods in one answer are asked again, even when only one has a unit', () => {
  assert.equal(yearsValue('one year in the ward then ten in the store'), null);
  assert.equal(yearsValue('we keep it 2 years, then 5 in the record room'), null);
  assert.equal(yearsValue('three years'), 3);
  assert.equal(yearsValue('18 months'), 1.5);
});

test('situations the review found without a suggestion now have one', () => {
  const ids = answers => {
    const interview = sessionFor('pharmacy');
    for (const [key, value] of Object.entries(answers)) give(interview, 'rx-' + key, value);
    return checkInterview(interview).todos.map(item => item.id);
  };
  assert.deepEqual(ids({ places: ['file'], named: 'no' }), ['open-access']);
  assert.deepEqual(ids({ places: ['computer'], named: 'no' }), ['computer', 'backup']);
  assert.deepEqual(ids({ places: ['computer'], named: 'yes' }), ['backup']);
  assert.deepEqual(ids({ details: ['idnumber'] }), ['id-numbers']);
  assert.deepEqual(ids({ outside: 'yes', agreement: 'yes' }), ['agreement-yes']);
  assert.deepEqual(ids({ destroyed: 'no' }), ['never-destroyed']);
  assert.deepEqual(ids({ years: 3, destroyed: 'no' }), []); // that pair is shown for checking instead
  assert.deepEqual(ids({ years: 'permanent', destroyed: 'no' }), ['forever']);
});

test('why it matters names a section or rule, only for findings that exist, and goes into the download', async () => {
  const { why, guideHeader } = await import('./site/guide.mjs');
  const source = readFileSync(new URL('./site/check.mjs', import.meta.url), 'utf8');
  for (const [id, text] of Object.entries(why)) {
    assert.ok(source.includes("id: '" + id + "'"), id + ' is not a finding');
    assert.match(text, /section \d|Rule \d/, id);
  }
  assert.match(guideHeader, /13 May 2027.*not legal advice/i);
  const interview = sessionFor('pharmacy');
  give(interview, 'rx-whatsapp', 'yes');
  give(interview, 'h1-years', 2);
  assert.equal(rowFor(interview, 'check:Prescriptions:phone').why, why.phone);
  assert.equal(rowFor(interview, 'check:Schedule H1 register:h1-years').why, ''); // it already cites its rule
  assert.match(createActionCsv(interview), /"Why it matters"/);
});

test('answers from the wording review are taken only when they are the whole answer', async () => {
  const { interpret } = await import('./site/voice.mjs');
  const { packs } = await import('./site/pack.mjs');
  const take = (key, said) => {
    const result = interpret(packs.audit.find(item => item.id === 'rx-' + key), said);
    return result.kind === 'answer' ? result.choice : result.kind;
  };
  assert.equal(take('locked', 'It has a password.'), 'yes');
  assert.equal(take('locked', 'पासवर्ड है'), 'yes');
  assert.equal(take('locked', 'खुला रहता है'), 'no');
  assert.equal(take('named', 'કોઈ પણ જોઈ શકે છે'), 'no');
  assert.equal(take('outside', 'nobody'), 'no');
  assert.equal(take('locked', 'पासवर्ड है पर किसी को पता है'), 'notUnderstood');
  assert.equal(take('locked', 'sometimes'), 'notUnderstood');
  assert.equal(take('whatsapp', 'sometimes'), 'yes');
});

test('a number read out digit by digit, or a short ID said with its name, is not kept', async () => {
  const { redactIdentifiers } = await import('./site/model.mjs');
  assert.equal(redactIdentifiers('call nine eight seven six five four three two one zero'), 'call [ID redacted]');
  assert.equal(redactIdentifiers('नौ आठ सात छह पांच चार तीन दो एक शून्य'), '[ID redacted]');
  assert.equal(redactIdentifiers('UHID 45821'), 'UHID [ID redacted]');
  assert.equal(redactIdentifiers('MRD number is 2231'), 'MRD number is [ID redacted]');
  for (const kept of ['we keep it two or three years', 'ABHA records since 2019', 'one two three']) {
    assert.equal(redactIdentifiers(kept), kept);
  }
});

test('a check cannot be dated in the past; today, a later day and clearing are allowed', () => {
  const interview = sessionFor('pharmacy');
  give(interview, 'rx-whatsapp', 'yes');
  const key = 'check:Prescriptions:phone';
  const set = value => {
    setAction(interview, rowFor(interview, key), 'due', value, '2026-11-29');
    return rowFor(interview, key).due;
  };
  assert.equal(set('2026-11-28'), '');
  assert.equal(set('2026-11-29'), '2026-11-29');
  assert.equal(set('2027-01-05'), '2027-01-05');
  assert.equal(set('2020-01-05'), '2027-01-05', 'a past date does not replace the one set');
  assert.equal(set('0202-01-05'), '2027-01-05', 'nor does a year half typed');
  assert.equal(set(''), '');
});

test('the filled examples open complete, with findings, a picture and nothing overdue', async () => {
  const { addExamplesOnce, buildExample } = await import('./site/example.mjs');
  const audit = buildExample('audit');
  const walk = buildExample('walk');
  for (const interview of [audit, walk]) {
    assert.equal(progressOf(interview).pending, 0);
    assert.equal(interview.respondent, 'Sample, filled earlier');
  }
  const found = checkInterview(audit);
  assert.deepEqual([found.mismatches.length, found.todos.length, found.unknowns.length], [2, 7, 1]);
  assert.equal(mapFrom(audit).links.length, 9);
  const planned = actionsFor(audit).filter(row => row.due);
  assert.equal(planned.length, 3);
  assert.ok(planned.every(row => row.due > new Date().toLocaleDateString('en-CA')));
  assert.equal(checkInterview(walk).todos.length, 3);
  assert.ok(!JSON.stringify(walk).includes('43210'), 'the made up phone number is hidden');

  const backing = new Map();
  const storage = { getItem: key => backing.get(key), setItem: (key, value) => backing.set(key, value) };
  addExamplesOnce(storage);
  assert.deepEqual(readInterviews(storage).map(item => item.sheet), ['audit', 'walk'], 'a first visit shows both');
  for (const item of readInterviews(storage)) removeInterview(item, storage);
  addExamplesOnce(storage);
  assert.equal(readInterviews(storage).length, 0, 'deleted samples do not come back');

  backing.clear();
  saveInterview(sessionFor('lab'), storage);
  addExamplesOnce(storage);
  assert.equal(readInterviews(storage).length, 1, 'nothing is added beside interviews already saved');
});

// ---- your own question sheet ----

const ownFile = 'Type,English,Hindi\r\nyes/no,Is the backup kept elsewhere?,क्या backup कहीं और रखते हैं?\r\n' +
  'open,"Who looks after it, by role?",इसे कौन संभालता है?\r\n';

const ownFor = text => {
  const read = readSheet(text);
  assert.equal(read.error, undefined, read.error);
  return newInterview({ department: 'pharmacy', sheet: 'own', language: 'en', hospital: 'H', respondent: 'R',
    own: { name: 'mine.csv', questions: read.questions } });
};

test('an uploaded file is read with quotes, line breaks, a byte order mark and other separators', () => {
  const read = readSheet('﻿' + ownFile);
  assert.deepEqual(read.languages, ['en', 'hi']);
  assert.deepEqual(read.questions.map(question => question.type), ['yes-no', 'text']);
  assert.equal(read.questions[1].prompts.en, 'Who looks after it, by role?');
  assert.equal(readSheet('English\n"He said ""locked"",\nthen left?"\n').questions[0].prompts.en, 'He said "locked", then left?');
  assert.equal(readSheet('Type;English\nyes/no;Is it locked?\n').questions[0].type, 'yes-no');
  assert.equal(readSheet('Type\tEnglish\nopen\tWhere is it?\n').questions[0].prompts.en, 'Where is it?');
  assert.equal(readSheet('hi,ગુજરાતી\nकहाँ है?,ક્યાં છે?\n\n,\n').questions.length, 1);
  assert.deepEqual(readSheet('en,Hindi\nOne?,एक?\nTwo?,\n').languages, ['en'], 'a half translated language is left out');
});

test('a file that cannot be used says why', () => {
  const reason = text => readSheet(text).error || 'accepted';
  assert.match(reason(''), /first row/);
  assert.match(reason('Question\nWhere?\n'), /first row/);
  assert.match(reason('English\n'), /no questions/i);
  assert.match(reason('Type,English\nmaybe,Where?\n'), /type must be/);
  assert.match(reason('Type,English\nopen,\n'), /no wording/);
  assert.match(reason('English\n' + 'Where?\n'.repeat(31)), /30 questions/);
  assert.match(reason('English\n' + 'a'.repeat(301) + '\n'), /300 characters/);
  assert.match(reason('English\n' + 'a'.repeat(100001)), /100 KB/);
  assert.match(reason('English,Hindi\nWhere?,????? ???\n'), /CSV UTF-8/);
  assert.match(reason('English\nWhere�?\n'), /CSV UTF-8/);
  assert.equal(reason('English\nReally????\n'), 'accepted');
  assert.match(reason('en,hi\nOne?,\n,दो?\n'), /No language/);
});

test('a language is off when the sheet lacks it or the browser cannot speak it', () => {
  const sheet = readSheet(ownFile);
  const voices = [{ lang: 'en-US' }, { lang: 'gu_IN' }];
  assert.equal(whyOff(sheet, voices, 'en'), '');
  assert.equal(whyOff(sheet, voices, 'hi'), 'No voice in this browser');
  assert.equal(whyOff(sheet, voices, 'gu'), 'Not in this sheet');
  assert.equal(whyOff(sheet, [], 'en'), 'No voice in this browser');
  assert.equal(whyOff(null, voices, 'en'), 'Add a file first');
  assert.ok(canSpeak([{ lang: 'hi-IN' }], 'hi') && !canSpeak([{ lang: 'hil' }], 'hi'));
});

test('answers to your own questions are recorded and downloaded, and nothing is checked', () => {
  const interview = ownFor(ownFile);
  assert.deepEqual(questionsFor(interview).map(question => question.id), ['Q1', 'Q2']);
  const [first, second] = questionsFor(interview);
  recordAnswer(interview, first, { status: 'answered', choice: 'no', text: 'no, never' });
  recordAnswer(interview, second, { status: 'answered', choice: '', text: 'the pharmacist, call 9876543210' });
  const result = checkInterview(interview);
  assert.deepEqual([result.mismatches, result.todos, result.unknowns], [[], [], []]);
  assert.deepEqual(actionsFor(interview), []);
  assert.deepEqual(mapFrom(interview).links, []);
  assert.deepEqual(registerFor(interview)[0].items.map(item => item.response), ['No', 'the pharmacist, call [phone redacted]']);
  const csv = createCsv(interview);
  assert.match(csv, /Own questions: mine\.csv/);
  assert.match(csv, /Does not certify compliance/);
  assert.equal(csv.trim().split('\r\n').length, 3);
  assert.equal(checkInterview(ownFor(ownFile)).unknowns.length, 2);
});

test('text from the file stays text in the download, and the template can be read back', () => {
  const interview = ownFor('Type,English\nopen,"=HYPERLINK(""x"")"\nopen,<img src=x onerror=alert(1)>\n');
  assert.ok(createCsv(interview).includes('"\'=HYPERLINK(""x"")"'), 'a formula is made harmless');
  assert.deepEqual(readSheet(ownTemplate).languages, ['en']);
  assert.equal(readSheet(ownTemplate).questions.length, 2);
});

test('every ready list reads as ten English questions, none asks for a name, and its department exists', () => {
  assert.equal(SAMPLE_LISTS.length, 5);
  for (const { file: name, department } of SAMPLE_LISTS) {
    assert.ok(departments[department], name);
    const read = readSheet(readFileSync(new URL(`site/samples/${name}.csv`, import.meta.url), 'utf8'));
    assert.equal(read.error, undefined, name);
    assert.equal(read.questions.length, 10, name);
    assert.deepEqual(read.languages, ['en'], name);
    assert.deepEqual([...new Set(read.questions.map(question => question.type))].sort(), ['text', 'yes-no'], name);
    assert.ok(!read.questions.some(({ prompts }) => /\bwhat is (the|your|their) name\b/i.test(prompts.en)), name);
  }
});

test('on your own yes or no question only an outright yes or no is saved', () => {
  const mine = ownQuestions(ownFor('English\nOne?\n'))[0];
  const asked = { ...mine, type: 'yes-no' };
  const read = said => {
    const result = interpret(asked, said);
    return result.kind === 'answer' ? result.choice : result.kind;
  };
  for (const said of ['yes', 'Yes, always', 'yeah we do', 'we do', 'they do', 'of course', 'sure', 'always', 'हाँ', 'जी हां']) {
    assert.equal(read(said), 'yes', said);
  }
  for (const said of ['no', 'No, the cupboard stays open', 'never', "we don't", 'they do not', 'not at all', 'जी नहीं']) {
    assert.equal(read(said), 'no', said);
  }
  assert.equal(read('not sure'), 'unsure');
  // what these mean depends on the question, so they are asked again
  for (const said of ['sometimes', 'it stays locked', 'we always keep it locked', 'it is locked', 'it stays open',
    'always locked', 'sometimes yes', 'we keep it there', 'the nurse does']) {
    assert.equal(read(said), 'notUnderstood', said);
  }
  assert.equal(ynDetail('it stays locked', true).value, null);
  assert.equal(ynDetail('it stays locked').value, 'yes', "the app's own questions are as before");
});

test('an Excel workbook picked by mistake says how to save it as CSV', () => {
  assert.match(readSheet('PK\u0003\u0004\u0014\u0000\u0006\u0000').error, /Excel workbook/);
  assert.equal(readSheet('English\nPK or not?\n').error, undefined);
});
