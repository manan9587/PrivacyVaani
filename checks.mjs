// node --test checks.mjs   (Node 20 or newer; the server checks also need Python 3)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { departments, languages, pack, spokenLines } from './site/pack.mjs';
import {
  createCsv, flagFor, newInterview, progressOf, questionsFor, readInterviews, recordAnswer, redactIdentifiers,
  registerFor, saveInterview
} from './site/model.mjs';
import {
  commandIn, hasDone, interpret, isBare, isEditCommand, periodInYears, stripDone, termsIn, ynDetail
} from './site/voice.mjs';

const sessionFor = (department, language) => newInterview({
  hospital: 'Seva Demo Hospital', respondent: 'Demo Pharmacist', department, language
});
const question = id => pack.find(item => item.id === id);
const answered = (text, choice = '') => ({ status: 'answered', choice, text });

test('16 starters across five departments with all five language paths', () => {
  assert.equal(pack.length, 16);
  assert.equal(new Set(pack.map(item => item.id)).size, 16);
  assert.deepEqual(Object.keys(languages), ['en', 'gu', 'hi', 'mr', 'kn']);
  for (const department of Object.keys(departments)) {
    for (const language of Object.keys(languages)) {
      const interview = sessionFor(department, language);
      const starters = questionsFor(interview);
      assert.ok(starters.length >= 3);
      for (const starter of starters) {
        assert.ok(starter.prompts[language]);
        const answer = starter.type === 'yes-no' ? { choice: 'yes' } : { text: 'Example answer' };
        recordAnswer(interview, starter, { status: 'answered', ...answer });
        for (const followup of questionsFor(interview).filter(item => item.parent === starter.id)) {
          assert.ok(followup.prompts[language]);
          assert.equal(followup.record, starter.record);
          recordAnswer(interview, followup, { status: 'answered', text: 'Example follow-up' });
        }
      }
      assert.equal(progressOf(interview).pending, 0);
    }
  }
});

test('every spoken line exists in every language', () => {
  const keys = Object.keys(spokenLines('en'));
  assert.equal(keys.length, 28);
  for (const language of Object.keys(languages)) {
    const lines = spokenLines(language);
    assert.deepEqual(Object.keys(lines), keys);
    for (const key of keys) assert.ok(lines[key]?.trim(), language + ' ' + key);
  }
});

test('changing WhatsApp use from yes to no removes the obsolete follow-up', () => {
  const interview = sessionFor('pharmacy', 'gu');
  const item = question('H4');
  for (const answer of [{ status: 'answered', choice: 'no' }, { status: 'unsure' }, { status: 'skipped' }]) {
    recordAnswer(interview, item, answer);
    assert.ok(!questionsFor(interview).some(entry => entry.id === 'H4a'));
  }
  recordAnswer(interview, item, { status: 'answered', choice: 'yes' });
  const followup = questionsFor(interview).find(entry => entry.id === 'H4a');
  assert.ok(followup);
  recordAnswer(interview, followup, { status: 'answered', text: 'Work phone' });
  recordAnswer(interview, item, { status: 'answered', choice: 'no' });
  assert.ok(!interview.answers.H4a);
  assert.ok(!registerFor(interview).flatMap(row => row.items).some(entry => entry.id === 'H4a'));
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
  recordAnswer(interview, pack[0], answered('3 વર્ષ'));
  const csv = createCsv(interview);
  assert.match(csv, /3 વર્ષ/);
  assert.match(csv, /"H1a"/);
  assert.match(csv, /Unanswered/);
  assert.match(csv, /"To check"/);
  assert.match(csv, /For discovery and review only/);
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
  assert.deepEqual(ynDetail('હા... ના ના'), { value: 'no', conflict: true });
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

test('typed editing instructions are never saved as answers', () => {
  assert.ok(isEditCommand('scratch that'));
  assert.ok(isEditCommand('જૂનું sentence delete કરી દો અને લખો: મને નથી ખબર'));
  assert.ok(!isEditCommand('we delete scanned copies after a month'));
  assert.equal(interpret(question('H2'), 'delete that').kind, 'editCommand');
});

test('periods are read from digits and number words', () => {
  assert.equal(periodInYears('3 years'), 3);
  assert.equal(periodInYears('ત્રણ વર્ષ'), 3);
  assert.equal(periodInYears('૨ વરસ'), 2);
  assert.equal(periodInYears('दो साल रखते हैं'), 2);
  assert.equal(periodInYears('पाच वर्षं'), 5);
  assert.equal(periodInYears('six months'), 0.5);
  assert.equal(periodInYears('in the cupboard'), null);
});

test('hospital words are picked out as chips in each script', () => {
  assert.deepEqual(termsIn('કબાટમાં રજિસ્ટર, ફાર્માસિસ્ટ ખોલે'), ['Register', 'Cupboard', 'Pharmacist']);
  assert.deepEqual(termsIn('sent on WhatsApp to the TPA'), ['WhatsApp', 'TPA']);
  assert.deepEqual(termsIn('the company'), []);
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

test('the register raises problems first', () => {
  const interview = sessionFor('pharmacy', 'en');
  recordAnswer(interview, question('H1'), answered('2 years'));
  assert.match(flagFor(question('H1'), interview.answers.H1).text, /under 3 years/);
  assert.equal(flagFor(question('H1'), answered('3 years')), null);
  assert.equal(flagFor(question('H1'), answered('five years')), null);
  recordAnswer(interview, question('H4'), answered('yes', 'yes'));
  assert.match(flagFor(question('H4'), interview.answers.H4).text, /WhatsApp/);
  recordAnswer(interview, question('H2'), answered('my number is 9876543210'));
  assert.match(flagFor(question('H2'), interview.answers.H2).text, /hidden/);
  const [first] = registerFor(interview);
  assert.ok(first.items.some(item => item.flag?.level === 'check'));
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
    assert.match((await get('/app.mjs')).headers.get('content-type'), /javascript/);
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

