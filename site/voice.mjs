// voice.mjs: turns what was said into what it means. Pure logic, no DOM, tested by checks.mjs.
// Five languages are handled together because hospital staff mix English work words into their own speech.

export const clean = text => String(text ?? '').trim().replace(/[.।!?,\s]+$/, '').trim();

const escapeRe = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BOUNDARY = '[\\s,.;:।!?]';

export const WORDS = {
  yes: ['yes', 'yeah', 'yep', 'we do', 'it does', 'they do', 'sometimes', 'always', 'ha', 'haa', 'haan', 'han', 'ji',
    'હા', 'હાં', 'જી', 'हाँ', 'हां', 'हा', 'जी हाँ', 'होय', 'हो', 'ಹೌದು', 'ಹೂಂ'],
  no: ['no', 'nope', 'not', 'never', 'na', 'naa', 'nahi', 'nahin', 'ના', 'નહીં', 'નહિ', 'નથી',
    'नहीं', 'नही', 'नाही', 'ना', 'ಇಲ್ಲ', 'ಬೇಡ'],
  done: ['bas', "that's all", 'that is all', 'બસ', 'बस', 'ಸಾಕು'],
  reject: ['no', 'wrong', 'nahi', 'nahin', 'na', 'ના', 'નહીં', 'નહિ', 'ખોટું', 'नहीं', 'नही', 'गलत', 'नाही', 'चूक', 'चुकीचं',
    'ತಪ್ಪು', 'ಇಲ್ಲ', 'ಅಲ್ಲ'],
  ok: ['ok', 'okay', 'correct', 'right', 'barabar', 'બરાબર', 'સાચું', 'ठीक', 'ठीक है', 'सही है', 'बरोबर', 'ಸರಿ'],
  save: ['save', 'save answer', 'જવાબ સેવ કરો', 'जवाब सेव करो', 'जवाब सेव करें', 'उत्तर सेव करा', 'ಉತ್ತರ ಸೇವ್ ಮಾಡಿ'],
  skip: ['skip', 'next', 'skip question', 'આગળ', 'છોડી દો', 'પ્રશ્ન છોડી દો', 'आगे', 'छोड़ दो', 'सवाल छोड़ दो',
    'पुढे', 'प्रश्न सोडा', 'ಮುಂದೆ', 'ಪ್ರಶ್ನೆ ಬಿಡಿ'],
  repeat: ['repeat', 'again', 'repeat question', 'ફરી', 'ફરીથી', 'પ્રશ્ન ફરી કહો', 'दोबारा', 'फिर से', 'सवाल दोहराओ',
    'पुन्हा', 'प्रश्न पुन्हा सांगा', 'ಮತ್ತೆ', 'ಇನ್ನೊಮ್ಮೆ', 'ಪ್ರಶ್ನೆ ಮತ್ತೆ ಹೇಳಿ'],
  back: ['back', 'go back', 'previous', 'પાછળ', 'પાછા', 'पीछे', 'मागे', 'ಹಿಂದೆ'],
  pause: ['pause', 'wait', 'pause interview', 'થોભો', 'એક મિનિટ', 'ઇન્ટરવ્યૂ થોભાવો', 'रुको', 'एक मिनट',
    'इंटरव्यू रोको', 'थांबा', 'एक मिनिट', 'इंटरव्ह्यू थांबवा', 'ನಿಲ್ಲಿ', 'ಒಂದು ನಿಮಿಷ', 'ಸಂದರ್ಶನ ನಿಲ್ಲಿಸಿ'],
  finish: ['finish', 'સમાપ્ત', 'समाप्त', 'ಮುಗಿಸಿ', 'ಮುಗಿಯಿತು'],
  none: ['none', 'nothing', 'કંઈ નહીં', 'કંઈ નથી', 'कुछ नहीं', 'काही नाही', 'ಏನೂ ಇಲ್ಲ'],
  filler: ['um', 'umm', 'uh', 'ah', 'hmm', 'hm', 'અં', 'હં', 'हम्म', 'अं']
};

const NOT_SURE = new RegExp([
  '(ખબર|ખ્યાલ|જાણ) *(નથી|નહીં|નહિ)', 'નથી *(ખબર|ખ્યાલ|જાણ)', 'પૂછવું પડ', 'પૂછીને', 'ચોક્કસ નથી', 'કદાચ',
  'not sure', 'unsure', "don'?t know", 'don’t know', 'no idea', 'maybe', 'need to (ask|check)',
  'pata nahi', 'khabar nathi', 'पता नहीं', 'मालूम नहीं', 'पूछना पड़', 'शायद', 'हो सकता',
  'माहित नाही', 'माहीत नाही', 'विचाराव. लाग', 'कदाचित', 'ಗೊತ್ತಿಲ್ಲ', 'ತಿಳಿದಿಲ್ಲ', 'ಕೇಳಬೇಕು', 'ಬಹುಶಃ'
].join('|'), 'i');
const YES_TAIL = /(છીએ|છે|છું|हैं|है|हूँ|हूं|आहे|आहेत|ತ್ತೇವೆ|ತ್ತೇನೆ|ಇದೆ|ಇವೆ)$/;
const NO_SUFFIX = /(ದಿಲ್ಲ|ತ್ತಿಲ್ಲ)(?=[\s,.;:।!?]|$)/g; // Kannada joins "not" to the verb

const wordRe = (list, flags) => new RegExp('(^|' + BOUNDARY + ')(' + list.map(escapeRe).join('|') + ')(?=' + BOUNDARY + '|$)', flags);
const lastHit = (text, list) => {
  let at = -1;
  for (const match of text.matchAll(wordRe(list, 'gi'))) at = match.index;
  return at;
};
const lastNo = text => {
  let at = lastHit(text, WORDS.no);
  for (const match of text.matchAll(NO_SUFFIX)) at = Math.max(at, match.index);
  return at;
};

// Yes, no or unsure from a bare word or a natural phrase. When both are spoken, the last one wins and is flagged.
export function ynDetail(text) {
  const value = clean(text);
  if (!value) return { value: null, conflict: false };
  if (NOT_SURE.test(value)) return { value: 'unsure', conflict: false };
  const yes = lastHit(value, WORDS.yes);
  const no = lastNo(value);
  if (yes >= 0 && no >= 0) return { value: yes > no ? 'yes' : 'no', conflict: true };
  if (no >= 0) return { value: 'no', conflict: false };
  if (yes >= 0 || YES_TAIL.test(value)) return { value: 'yes', conflict: false };
  return { value: null, conflict: false };
}

// True when the whole utterance is exactly one command. A command word inside a sentence is part of the answer.
export function isBare(text, kind) {
  const value = clean(text).toLowerCase().replace(/’/g, "'");
  return !!value && WORDS[kind].some(word => word.toLowerCase() === value);
}

export function commandIn(text) {
  return ['save', 'skip', 'repeat', 'back', 'pause', 'finish'].find(kind => isBare(text, kind));
}

const donePattern = () => '(^|' + BOUNDARY + ')(' + WORDS.done.map(escapeRe).join('|') + ')[\\s.।!]*$';
export const hasDone = text => new RegExp(donePattern(), 'i').test(String(text));
export const stripDone = text => String(text).replace(new RegExp('[\\s,.।]*' + donePattern(), 'i'), '').trim();

// A voice keyboard sometimes types an editing instruction instead of obeying it. That is never an answer.
const EDIT_COMMAND = new RegExp([
  '\\b(scratch that|undo that|delete that|erase that|rewrite that)\\b', 'delete the (old|last) sentence', 'old sentence',
  'જૂનું (sentence|વાક્ય)', 'ડિલીટ કર', 'કાઢી નાખો અને લખો', '(લખો|લખી દો|लिखो|लिहा|ಬರೆಯಿರಿ)\\s*[:：]',
  'मिटा (दो|दे)', 'डिलीट कर', 'पुसून टाक', 'ಡಿಲೀಟ್ ಮಾಡಿ'
].join('|'), 'i');
export const isEditCommand = text => EDIT_COMMAND.test(String(text));

export const asciiDigits = text => String(text)
  .replace(/[૦-૯]/g, d => d.charCodeAt(0) - 0x0AE6)
  .replace(/[०-९]/g, d => d.charCodeAt(0) - 0x0966)
  .replace(/[೦-೯]/g, d => d.charCodeAt(0) - 0x0CE6);

// Number words in five languages to digits, so "ત્રણ વર્ષ" and "three years" compare the same way.
const NUM = {};
const addWords = (list, values) => list.split(' ').forEach((word, i) => { NUM[word] = values ? values[i] : i; });
addWords('zero one two three four five six seven eight nine ten eleven twelve');
addWords('શૂન્ય એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર');
addWords('शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह');
addWords('शून्य एक दोन तीन चार पाच सहा सात आठ नऊ दहा अकरा बारा');
addWords('ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು');
Object.assign(NUM, { पाँच: 5, दोन: 2, 'ek': 1, 'be': 2, 'tran': 3, 'teen': 3, 'char': 4, 'panch': 5,
  દોઢ: 1.5, અઢી: 2.5, डेढ़: 1.5, ढाई: 2.5, दीड: 1.5, अडीच: 2.5 });

const YEAR = '(years?|yrs?|વર્ષ|વરસ|साल|वर्ष|वर्षं|वर्षे|ವರ್ಷ)';
const MONTH = '(months?|મહિના|महीने|महीना|महिने|महिना|ತಿಂಗಳು)';

// The period named in an answer, in years, or null when no period was said.
export function periodInYears(text) {
  const words = asciiDigits(text).toLowerCase().split(/\s+/).map(word => {
    const bare = word.replace(/[.,;:!?।]+$/, '');
    return Object.hasOwn(NUM, bare) ? String(NUM[bare]) : word;
  }).join(' ');
  const years = words.match(new RegExp('(\\d+(?:\\.\\d+)?)\\s*[-]?\\s*' + YEAR, 'i'));
  if (years) return Number(years[1]);
  const months = words.match(new RegExp('(\\d+)\\s*[-]?\\s*' + MONTH, 'i'));
  return months ? Number(months[1]) / 12 : null;
}

// Hospital words worth showing back as chips: places, people, channels and recipients.
export const TERMS = [
  ['Register', ['register', 'રજિસ્ટર', 'रजिस्टर', 'ರಿಜಿಸ್ಟರ್']],
  ['Paper file', ['file', 'folder', 'ફાઇલ', 'ફાઈલ', 'फ़ाइल', 'फाइल', 'फाईल', 'ಫೈಲ್']],
  ['Cupboard', ['cupboard', 'almirah', 'almira', 'rack', 'કબાટ', 'અલમારી', 'अलमारी', 'कपाट', 'ಕಪಾಟ', 'ಬೀರು']],
  ['Record room', ['record room', 'રેકોર્ડ રૂમ', 'रिकॉर्ड रूम', 'रेकॉर्ड रूम', 'ರೆಕಾರ್ಡ್ ರೂಮ್']],
  ['Computer', ['computer', 'pc', 'software', 'system', 'કમ્પ્યુટર', 'कंप्यूटर', 'कम्प्यूटर', 'संगणक', 'ಕಂಪ್ಯೂಟರ್']],
  ['Server or backup', ['server', 'backup', 'cloud', 'બેકઅપ', 'સર્વર', 'बैकअप', 'सर्वर', 'बॅकअप', 'ಬ್ಯಾಕಪ್', 'ಸರ್ವರ್']],
  ['WhatsApp', ['whatsapp', 'વોટ્સએપ', 'વૉટ્સએપ', 'व्हाट्सएप', 'व्हाट्सऐप', 'व्हॉट्सॲप', 'ವಾಟ್ಸಾಪ್', 'ವಾಟ್ಸ್‌ಆ್ಯಪ್']],
  ['Phone', ['phone', 'mobile', 'ફોન', 'મોબાઇલ', 'फ़ोन', 'फोन', 'मोबाइल', 'ಫೋನ್', 'ಮೊಬೈಲ್']],
  ['Email', ['email', 'e-mail', 'mail', 'ઇમેલ', 'ईमेल', 'इमेल', 'ಇಮೇಲ್']],
  ['TPA', ['tpa', 'ટીપીએ', 'टीपीए', 'ಟಿಪಿಎ']],
  ['Insurer', ['insurance', 'insurer', 'વીમા', 'बीमा', 'विमा', 'ವಿಮೆ']],
  ['Laboratory', ['lab', 'laboratory', 'લેબ', 'लैब', 'लॅब', 'ಲ್ಯಾಬ್']],
  ['Vendor', ['vendor', 'વેન્ડર', 'वेंडर', 'व्हेंडर', 'ವೆಂಡರ್']],
  ['Doctor', ['doctor', 'ડોક્ટર', 'ડૉક્ટર', 'डॉक्टर', 'ಡಾಕ್ಟರ್', 'ವೈದ್ಯ']],
  ['Nurse', ['nurse', 'નર્સ', 'नर्स', 'ನರ್ಸ್']],
  ['Pharmacist', ['pharmacist', 'ફાર્માસિસ્ટ', 'फार्मासिस्ट', 'ಫಾರ್ಮಸಿಸ್ಟ್']],
  ['Staff', ['staff', 'સ્ટાફ', 'स्टाफ', 'ಸಿಬ್ಬಂದಿ']]
];

// Latin forms need a word boundary on both sides. Indic forms may carry an ending, so only the start is checked.
export function hasForm(text, form) {
  const haystack = String(text).toLowerCase();
  const needle = form.toLowerCase();
  const latin = /^[\x00-\x7f]+$/.test(needle);
  for (let i = haystack.indexOf(needle); i !== -1; i = haystack.indexOf(needle, i + 1)) {
    const before = i > 0 ? haystack[i - 1] : ' ';
    const after = haystack[i + needle.length] ?? ' ';
    if (latin ? !/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after) : !/[\p{L}\p{M}]/u.test(before)) return true;
  }
  return false;
}

export function termsIn(text) {
  return TERMS.filter(([, forms]) => forms.some(form => hasForm(text, form))).map(([label]) => label);
}

// One place that decides what an utterance means for a question.
export function interpret(question, rawText) {
  const text = clean(stripDone(rawText));
  if (!text || isBare(text, 'filler')) return { kind: 'empty', text };
  const command = commandIn(text);
  if (command) return { kind: command, text };
  if (isEditCommand(text)) return { kind: 'editCommand', text };
  if (question.type === 'yes-no') {
    const detail = ynDetail(text);
    if (!detail.value) return { kind: 'notUnderstood', text };
    return {
      kind: 'answer', text, choice: detail.value,
      flag: detail.conflict ? 'Both yes and no were said. The last one was taken.' : ''
    };
  }
  if (NOT_SURE.test(text) && text.split(/\s+/).length <= 6) return { kind: 'unsure', text };
  if (isBare(text, 'none')) return { kind: 'answer', text, choice: '', flag: '' };
  return { kind: 'answer', text, choice: '', flag: '' };
}
