// voice.mjs: turns what was said into the one value a question asks for. Pure logic, no DOM, tested by checks.mjs.
// Five languages are handled together because hospital staff mix English work words into their own speech.
// People may talk as long as they like: only the value is picked out, and the words are kept beside it.
import { options } from './pack.mjs';
import { addedWords } from './words.mjs';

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
  filler: ['um', 'umm', 'uh', 'ah', 'hmm', 'hm', 'અં', 'હં', 'हम्म', 'अं']
};
// "both" answers questions that offer two ways, such as destroyed or deleted.
const BOTH = ['both', 'दोनों', 'બંને', 'दोन्ही', 'ಎರಡೂ'];
WORDS.yes.push(...BOTH);
// Words and phrases from the language review. A polite "no" also means "that is wrong".
for (const [kind, list] of Object.entries(addedWords)) WORDS[kind] = [...new Set([...WORDS[kind], ...list])];
WORDS.reject = [...new Set([...WORDS.reject, ...addedWords.no])];
// Their yes and no phrases are matched whole: "जी नहीं" is a no, "हो ना" is a yes.
const PHRASES = [...addedWords.yes.map(phrase => [phrase, 'yes']), ...addedWords.no.map(phrase => [phrase, 'no'])]
  .sort((a, b) => b[0].length - a[0].length);

const NOT_SURE = new RegExp([
  '(ખબર|ખ્યાલ|જાણ) *(નથી|નહીં|નહિ)', 'નથી *(ખબર|ખ્યાલ|જાણ)', 'પૂછવું પડ', 'પૂછીને', 'ચોક્કસ નથી', 'કદાચ',
  'not sure', 'unsure', "don'?t know", 'don’t know', 'no idea', 'maybe', 'need to (ask|check)',
  'pata nahi', 'khabar nathi', 'पता नहीं', 'मालूम नहीं', 'पूछना पड़', 'शायद', 'हो सकता',
  'माहित नाही', 'माहीत नाही', 'विचाराव. लाग', 'कदाचित', 'ಗೊತ್ತಿಲ್ಲ', 'ತಿಳಿದಿಲ್ಲ', 'ಕೇಳಬೇಕು', 'ಬಹುಶಃ'
].join('|'), 'i');
const YES_TAIL = /(છીએ|છે|છું|हैं|है|हूँ|हूं|आहे|आहेत|ತ್ತೇವೆ|ತ್ತೇನೆ|ಇದೆ|ಇವೆ)$/;
const NO_SUFFIX = /(ದಿಲ್ಲ|ತ್ತಿಲ್ಲ)(?=[\s,.;:।!?]|$)/g; // Kannada joins "not" to the verb
// Words that answer the question when they come first.
const OPENS_YES = ['yes', 'yeah', 'yep', 'ha', 'haa', 'haan', 'han', 'ji', 'sometimes', 'always',
  'હા', 'હાં', 'જી', 'हाँ', 'हां', 'हा', 'जी', 'होय', 'हो', 'ಹೌದು', 'ಹೂಂ', ...BOTH];
const OPENS_NO = ['no', 'nope', 'never', 'na', 'naa', 'nahi', 'nahin', 'ના', 'નહીં', 'નહિ', 'नहीं', 'नही', 'नाही', 'ना',
  'ಇಲ್ಲ', 'ಬೇಡ'];
const CORRECTING = /\b(sorry|i mean|actually|wait)\b/i;

// "we do not" must not be read as "we do". "ಮಾತ್ರ ಅಲ್ಲ" is "not only", which denies nothing.
const plainNot = text => text.replace(/\b(do|does|did)\s+not\b|\b(don|doesn|didn)['’]?t\b/gi, 'not')
  .replace(/(ಮಾತ್ರ|ಅಷ್ಟೇ)\s+ಅಲ್ಲ(?=[\s,.;!?]|$)/g, ' ');
const firstWord = text => text.toLowerCase().split(/[\s,.;:।!?]+/).filter(Boolean)[0] ?? '';

const joined = text => String(text).replace(/[\u200c\u200d]/g, '');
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

const phrased = text => PHRASES.reduce((out, [phrase, value]) =>
  out.replace(new RegExp('(^|' + BOUNDARY + ')' + escapeRe(phrase) + '(?=' + BOUNDARY + '|$)', 'gi'), '$1' + value), text);
// Politeness carries no yes or no of its own: in "जी नहीं" or "ના જી" the other word is the answer.
const POLITE = /^(?:जी|જી|ji)[\s,]+|[\s,]+(?:जी|જી|ji)$/gi;
const impolite = text => {
  const rest = text.replace(POLITE, '');
  return rest !== text && (lastHit(rest, WORDS.yes) >= 0 || lastNo(rest) >= 0) ? rest : text;
};

// Yes, no or unsure. A yes or no said first decides; a mix that does not open with one is asked again (null).
export function ynDetail(text) {
  const said = clean(text);
  if (!said) return { value: null, conflict: false };
  const doubt = said.search(NOT_SURE);
  if (doubt >= 0 && doubt < 8) return { value: 'unsure', conflict: false };
  const value = impolite(phrased(plainNot(said)));
  const yes = lastHit(value, WORDS.yes);
  const no = lastNo(value);
  const conflict = yes >= 0 && no >= 0;
  // "yes no no" and "yes, no problem" are too short to tell which was meant
  const muddled = conflict && value.split(/[\s,.;:।!?]+/).filter(Boolean).length <= 4;
  if (!muddled && !CORRECTING.test(value)) {
    if (OPENS_YES.includes(firstWord(value))) return { value: 'yes', conflict };
    if (OPENS_NO.includes(firstWord(value))) return { value: 'no', conflict };
  }
  if (conflict) return { value: null, conflict };
  if (doubt >= 0) return { value: 'unsure', conflict: false };
  if (no >= 0) return { value: 'no', conflict: false };
  // A short sentence ending like "we send it" is a yes. A long story ending that way is not.
  if (yes >= 0 || (value.split(/\s+/).length <= 6 && YES_TAIL.test(value))) return { value: 'yes', conflict: false };
  return { value: null, conflict: false };
}

// True when the whole utterance is exactly one command. A command word inside a sentence is part of the answer.
export function isBare(text, kind) {
  const value = joined(clean(text)).toLowerCase().replace(/’/g, "'");
  return !!value && WORDS[kind].some(word => joined(word).toLowerCase() === value);
}

export function commandIn(text) {
  return ['save', 'skip', 'repeat', 'back', 'pause', 'finish'].find(kind => isBare(text, kind));
}

// "No, only the cupboard" replaces what was shown instead of adding to it.
export const startsWithNo = text => WORDS.reject.includes(firstWord(String(text)));

const donePattern = () => '(^|' + BOUNDARY + ')(' + WORDS.done.map(escapeRe).join('|') + ')[\\s.।!]*$';
export const hasDone = text => new RegExp(donePattern(), 'i').test(String(text));
export const stripDone = text => String(text).replace(new RegExp('[\\s,.।]*' + donePattern(), 'i'), '').trim();

export const asciiDigits = text => String(text)
  .replace(/[૦-૯]/g, d => d.charCodeAt(0) - 0x0AE6)
  .replace(/[०-९]/g, d => d.charCodeAt(0) - 0x0966)
  .replace(/[೦-೯]/g, d => d.charCodeAt(0) - 0x0CE6);

// Number words in five languages to digits, so "ત્રણ વર્ષ" and "three years" compare the same way.
const NUM = {};
const addWords = (list, values) => list.split(' ').forEach((word, i) => { NUM[word] = values ? values[i] : i; });
addWords('zero one two three four five six seven eight nine ten eleven twelve');
addWords('thirteen fourteen fifteen sixteen eighteen twenty thirty', [13, 14, 15, 16, 18, 20, 30]);
addWords('શૂન્ય એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ દસ અગિયાર બાર');
addWords('शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह');
addWords('शून्य एक दोन तीन चार पाच सहा सात आठ नऊ दहा अकरा बारा');
addWords('ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು');
Object.assign(NUM, { पाँच: 5, दोन: 2, 'ek': 1, 'be': 2, 'tran': 3, 'teen': 3, 'char': 4, 'panch': 5,
  દોઢ: 1.5, અઢી: 2.5, डेढ़: 1.5, ढाई: 2.5, दीड: 1.5, अडीच: 2.5 });
delete NUM.be; // "to be kept" is not "two"

const YEAR = '(?:years?|yrs?|વર્ષ|વરસ|साल|वर्ष|वर्षं|वर्षे|ವರ್ಷ)';
const MONTH = '(?:months?|મહિના|महीने|महीना|महिने|महिना|ತಿಂಗಳು)';
const RANGE = new RegExp('\\d+\\s*(?:-|to|or|થી|કે|से|या|ते|किंवा)\\s*\\d+\\s*(?:' + YEAR + '|' + MONTH + ')', 'i');
const FOREVER = /forever|permanent|life ?long|never (delete|destroy|throw)|always keep|કાયમ|हमेशा|कायम|ಶಾಶ್ವತ|ಯಾವಾಗಲೂ ಇಡ/i;

const numbered = text => asciiDigits(text).toLowerCase().replace(/\ba year\b/g, '1 year').split(/\s+/).map(word => {
  const bare = word.replace(/[.,;:!?।]+$/, '');
  return Object.hasOwn(NUM, bare) ? String(NUM[bare]) : word;
}).join(' ');

// Every different period named, in years. "Five years, now one year" gives two, so the app asks which.
export function periodsIn(text) {
  const words = numbered(text);
  const found = [...words.matchAll(new RegExp('(\\d+(?:\\.\\d+)?)\\s*-?\\s*' + YEAR, 'gi'))].map(m => Number(m[1]));
  for (const match of words.matchAll(new RegExp('(\\d+)\\s*-?\\s*' + MONTH, 'gi'))) found.push(Number(match[1]) / 12);
  return [...new Set(found)];
}

// The answer to "how many years": one period, a bare number, or "permanent". Null means ask again.
export function yearsValue(text) {
  const words = numbered(text);
  if (RANGE.test(words)) return null;
  const periods = periodsIn(text);
  if (periods.length) return periods.length === 1 ? periods[0] : null;
  const parts = words.split(/\s+/).map(word => word.replace(/[.,;:!?।]+$/, '')).filter(Boolean);
  const numbers = parts.filter(word => /^\d+(\.\d+)?$/.test(word));
  if (parts.length <= 3 && numbers.length === 1) return Number(numbers[0]);
  return FOREVER.test(text) ? 'permanent' : null;
}

// Latin forms need a word boundary on both sides. Indic forms may carry an ending, so only the start is checked.
function findForm(text, form) {
  const haystack = String(text).toLowerCase();
  const needle = form.toLowerCase();
  const latin = /^[\x00-\x7f]+$/.test(needle);
  for (let i = haystack.indexOf(needle); i !== -1; i = haystack.indexOf(needle, i + 1)) {
    const before = i > 0 ? haystack[i - 1] : ' ';
    const after = haystack[i + needle.length] ?? ' ';
    if (latin ? !/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after) : !/[\p{L}\p{M}]/u.test(before)) return i;
  }
  return -1;
}
export const hasForm = (text, form) => findForm(text, form) >= 0;

// The longest name wins, so that "drug name" is medical and not also the patient's name.
function namedIn(part, choices) {
  const forms = choices.flatMap(choice => choice.forms.map(form => [joined(form), choice.id]))
    .sort((a, b) => b[0].length - a[0].length);
  const found = new Set();
  let rest = part;
  for (const [form, id] of forms) {
    for (let at = findForm(rest, form); at >= 0; at = findForm(rest, form)) {
      found.add(id);
      rest = rest.slice(0, at) + ' '.repeat(form.length) + rest.slice(at + form.length);
    }
  }
  return found;
}

const NEGATIONS = ['no', 'not', 'never', 'nothing', 'without', 'dont', 'નથી', 'નહીં', 'નહિ', 'नहीं', 'नही', 'नाही', 'ಇಲ್ಲ'];
const JOINTS = /[,.;।!?]|\s(?:and|but|then|અને|પણ|और|लेकिन|आणि|पण|ಮತ್ತು)\s/i;

// Every listed value named in a part of the answer that does not say "not". The rest of a story is skipped.
export function pickedValues(text, choices) {
  const parts = plainNot(joined(text))
    .replace(/\bnot only\b/gi, 'also')
    .replace(/\boutside (lab|test)s?( reports?)?/gi, ' ') // the name of a record, not a place
    .split(JOINTS)
    .filter(part => !NEGATIONS.some(word => hasForm(part, word)) && !part.match(NO_SUFFIX));
  const found = new Set(parts.flatMap(part => [...namedIn(part, choices)]));
  return choices.filter(choice => found.has(choice.id)).map(choice => choice.id);
}

// One place that decides what an utterance means for a question.
export function interpret(question, rawText) {
  const text = clean(stripDone(rawText));
  if (!text || isBare(text, 'filler')) return { kind: 'empty', text };
  const command = commandIn(text);
  if (command) return { kind: command, text };
  if (question.type === 'yes-no') {
    const { value } = ynDetail(text);
    if (value === 'unsure') return { kind: 'unsure', text };
    return value ? { kind: 'answer', text, choice: value } : { kind: 'notUnderstood', text };
  }
  if (NOT_SURE.test(text) && text.split(/\s+/).length <= 6) return { kind: 'unsure', text };
  if (question.type === 'text') return { kind: 'answer', text, choice: '' }; // Walk through: the words are the answer
  const value = question.type === 'years' ? yearsValue(text) : pickedValues(text, options[question.options]);
  const found = Array.isArray(value) ? value.length > 0 : value !== null;
  return found ? { kind: 'answer', text, choice: '', value } : { kind: 'notUnderstood', text };
}
