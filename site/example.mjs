// example.mjs: two made up interviews, so that a finished result can be seen before answering anything. They are
// put under Saved interviews on a first visit. Every sentence goes through the same code as a spoken answer.
// null means "Not sure".
import { actionsFor, setAction, today } from './check.mjs';
import { newInterview, questionsFor, readInterviews, recordAnswer, saveInterview } from './model.mjs';
import { interpret } from './voice.mjs';

export const examples = {
  audit: {
    id: 'example-audit',
    said: {
      'h1-details': 'Patient name and the medicine',
      'h1-places': 'In the cupboard, the old registers go to the record room, and entries are typed into the computer',
      'h1-locked': 'Yes',
      'h1-named': 'Yes, only the pharmacist',
      'h1-whatsapp': 'No',
      'h1-outside': 'No',
      'h1-years': 'Two years',
      'h1-destroyed': 'Yes',
      'rx-details': 'Name, phone number, medicines and the payment',
      'rx-places': 'Paper stays in the file, a scan goes to the computer, a photo stays on the phone, and backup goes to the cloud',
      'rx-locked': 'No',
      'rx-named': 'Yes',
      'rx-whatsapp': 'Yes, patients send us a photo of it',
      'rx-outside': 'Yes, the cloud vendor has a copy',
      'rx-agreement': 'No',
      'rx-years': 'One year',
      'rx-destroyed': null
    },
    // Someone has started on three actions, so that who, status and date are filled in. `days` is from today.
    plans: [
      { key: 'check:Prescriptions:agreement', who: 'admin', status: 'checking', days: 11,
        note: 'Ask for the contract with the cloud vendor' },
      { key: 'check:Prescriptions:phone', who: 'it', days: 6,
        note: 'Check whose phone and whether photos are still on it' },
      { key: 'check:Schedule H1 register:h1-years', who: 'pharmacy', status: 'checking', days: 3 }
    ]
  },
  walk: {
    id: 'example-walk',
    said: {
      H1: 'Two years.',
      H1a: 'From the date of the last entry.',
      H2: 'It stays in the cupboard and the pharmacist opens it. If it is urgent, call 98765 43210.',
      H3: 'The paper copy goes into the monthly file and a scan stays on the pharmacy computer.',
      H4: 'Yes, some patients send them on WhatsApp',
      H4a: 'It is the pharmacy phone, and the two pharmacists can see it.'
    },
    plans: []
  }
};

export function buildExample(sheet, now = new Date()) {
  const { id, said, plans } = examples[sheet];
  const interview = newInterview({
    hospital: 'Demo Hospital', respondent: 'Sample, filled earlier', department: 'pharmacy', language: 'en', sheet
  }, now.toISOString(), id);
  let question;
  while ((question = questionsFor(interview).find(item => !interview.answers[item.id]))) {
    const words = said[question.id];
    if (words === null) {
      recordAnswer(interview, question, { status: 'unsure', text: '' });
      continue;
    }
    const { choice, value } = interpret(question, words);
    recordAnswer(interview, question, { status: 'answered', choice, value, text: words });
  }
  for (const { key, days, ...fields } of plans) {
    const row = actionsFor(interview).find(item => item.key === key);
    const due = new Date(now);
    due.setDate(due.getDate() + days);
    for (const [name, value] of Object.entries({ ...fields, due: due.toLocaleDateString('en-CA') })) {
      setAction(interview, row, name, value, today());
    }
  }
  return interview;
}

export const addedKey = 'hospital-voice-samples-added';

// Once for each browser, and only if nothing is saved yet. A sample that is deleted does not come back.
export function addExamplesOnce(storage = localStorage, now = new Date()) {
  if (storage.getItem(addedKey)) return;
  if (!readInterviews(storage).length) { // the last one saved is listed first
    for (const sheet of ['walk', 'audit']) saveInterview(buildExample(sheet, now), storage, now.toISOString());
  }
  storage.setItem(addedKey, 'yes');
}
