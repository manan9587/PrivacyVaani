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
const DOUBLE_NO = ['no no', 'no no no', 'नहीं नहीं', 'ના ના', 'नाही नाही', 'ಇಲ್ಲ ಇಲ್ಲ'];
WORDS.no.push(...DOUBLE_NO);
WORDS.reject = [...new Set([...WORDS.reject, ...addedWords.no, ...DOUBLE_NO, 'nope', 'that is wrong', "that's wrong",
  'thats wrong', 'no that is wrong', "no that's wrong", 'that is not right', "that's not right", 'not right',
  'not correct', 'wrong answer'])];
// Longer and polite forms of the commands, and how a browser writes the English word when another language
// is selected. A command still has to be the whole utterance.
const SPOKEN_AS = {
  skip: ['skip it', 'skip this', 'next question', 'સ્કિપ', 'સ્કીપ', 'स्किप', 'ಸ್ಕಿಪ್'],
  repeat: ['repeat that', 'repeat it', 'say again', 'repeat the question', 'રિપીટ', 'રીપીટ', 'रिपीट', 'ರಿಪೀಟ್'],
  back: ['previous question', 'બેક', 'बैक', 'बॅक', 'ಬ್ಯಾಕ್'],
  pause: ['paws', 'pause it', 'પોઝ', 'पॉज', 'पॉज़', 'पॉझ', 'ಪಾಸ್', 'ಪಾಜ್', 'ನಿಲ್ಲಿಸಿ', 'रुकिए', 'रुकें']
};
for (const [kind, list] of Object.entries(SPOKEN_AS)) WORDS[kind] = [...new Set([...WORDS[kind], ...list])];
// Their yes and no phrases are matched whole: "जी नहीं" is a no, "हो ना" is a yes.
const PHRASES = [...addedWords.yes.map(phrase => [phrase, 'yes']), ...addedWords.no.map(phrase => [phrase, 'no'])]
  .sort((a, b) => b[0].length - a[0].length);

const NOT_SURE = new RegExp([
  '(ખબર|ખ્યાલ|જાણ) *(નથી|નહીં|નહિ)', 'નથી *(ખબર|ખ્યાલ|જાણ)', 'પૂછવું પડ', 'પૂછીને', 'ચોક્કસ નથી', 'કદાચ',
  'not sure', 'unsure', "don'?t know", 'don’t know', 'no idea', 'maybe', 'need to (ask|check)',
  'pata nahi', 'khabar nathi', 'पता नहीं', 'मालूम नहीं', 'पूछना पड़', 'शायद', 'हो सकता',
  'माहित नाही', 'माहीत नाही', 'विचाराव. लाग', 'कदाचित', 'ಗೊತ್ತಿಲ್ಲ', 'ತಿಳಿದಿಲ್ಲ', 'ಕೇಳಬೇಕು', 'ಬಹುಶಃ'
].join('|'), 'i');
const NO_SUFFIX = /(ದಿಲ್ಲ|ತ್ತಿಲ್ಲ)(?=[\s,.;:।!?]|$)/g; // Kannada joins "not" to the verb
// Words that answer the question when they come first.
const OPENS_YES = ['yes', 'yeah', 'yep', 'ha', 'haa', 'haan', 'han', 'ji', 'sometimes', 'always',
  'હા', 'હાં', 'જી', 'हाँ', 'हां', 'हा', 'जी', 'होय', 'हो', 'ಹೌದು', 'ಹೂಂ', ...BOTH];
const OPENS_NO = ['no', 'nope', 'never', 'na', 'naa', 'nahi', 'nahin', 'ના', 'નહીં', 'નહિ', 'नहीं', 'नही', 'नाही', 'ना',
  'ಇಲ್ಲ', 'ಬೇಡ'];
const CORRECTING = /\b(sorry|i mean|actually|wait)\b/i;

// "we do not" must not be read as "we do". "ಮಾತ್ರ ಅಲ್ಲ" is "not only", which denies nothing.
const plainNot = text => text.replace(/\b(do|does|did)\s+not\b|\b(don|doesn|didn)['’]?t\b/gi, 'not')
  .replace(/\b(isn|aren|wasn|weren|won)['’]?t\b/gi, 'not')
  .replace(/(ಮಾತ್ರ|ಅಷ್ಟೇ)\s+ಅಲ್ಲ(?=[\s,.;!?]|$)/g, ' ');
// Set phrases with a "no" in them that deny nothing.
const IDIOMS = /\bno (problem|doubt|worries|issue|issues)\b|कोई (दिक्कत|बात|समस्या) (नहीं|नही)|(કોઈ|કાંઈ) વાંધો (નહીં|નથી)|काही हरकत नाही|ತೊಂದರೆ ಇಲ್ಲ/gi;
// Words that mean yes only while nothing in the sentence says no.
const SURELY = /^(sure|of course|absolutely|definitely|बिल्कुल|बिलकुल|ज़रूर|जरूर|ચોક્કસ|नक्की|ಖಂಡಿತ)(?=[\s,.;।!?]|$)/i;
const SAYS_LOCKED = /\b(it is|it's|it stays|it remains|stays|always)\s+(always\s+|kept\s+)?locked\b/i;
// "never leave it unlocked" and "never left open" mean yes to a lock and no to the verb: ask again.
const TURNED_ROUND = /\b(not|never)\b[^,.;]*\b(unlocked|left open|leave it open|leave it unlocked|keep it open)\b/i;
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

// A question from the person's own list: what "it stays locked" or "sometimes" means depends on a question the
// app has never seen. So only an answer that says yes or no outright counts, and anything else is asked again.
const PLAIN_ANSWERS = ['we do', 'we do not', "we don't", 'it does', 'it does not', "it doesn't", 'they do',
  'they do not', "they don't", 'of course', 'sure', 'not at all', 'always', ...BOTH];
function saidOutright(text) {
  const plain = clean(text).replace(/’/g, "'").toLowerCase().replace(/,/g, '').replace(/\s+/g, ' ');
  if (PLAIN_ANSWERS.includes(plain)) return true;
  const first = firstWord(impolite(phrased(text.replace(IDIOMS, ' '))).replace(/^[\s,.;]+/, ''));
  return !['sometimes', 'always', ...BOTH].includes(first) && (OPENS_YES.includes(first) || OPENS_NO.includes(first));
}

export function ynDetail(text, ownQuestion = false) {
  const detail = readYesNo(text);
  if (!ownQuestion || !['yes', 'no'].includes(detail.value) || saidOutright(clean(text))) return detail;
  return { value: null, conflict: false };
}

// Yes, no or unsure. A yes or no said first decides; a mix that does not open with one is asked again (null).
function readYesNo(text) {
  const said = clean(text);
  if (!said) return { value: null, conflict: false };
  const doubt = said.search(NOT_SURE);
  if (doubt >= 0 && doubt < 8) return { value: 'unsure', conflict: false };
  const value = impolite(phrased(plainNot(said.replace(IDIOMS, ' ')))).replace(/^[\s,.;]+/, '').trim();
  if (TURNED_ROUND.test(value)) return { value: null, conflict: true };
  if (OPENS_NO.includes(firstWord(value)) && SAYS_LOCKED.test(value)) return { value: null, conflict: true };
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
  // A sentence that only ends in "is" or "do" is not a yes: "it stays open" ends the same way. Ask again.
  if (yes >= 0) return { value: 'yes', conflict: false };
  if (SURELY.test(value) || SAYS_LOCKED.test(value)) return { value: 'yes', conflict: false };
  return { value: null, conflict: false };
}

// True when the whole utterance is exactly one command. A command word inside a sentence is part of the answer.
export function isBare(text, kind) {
  const plain = word => joined(word).toLowerCase().replace(/’/g, "'").replace(/[\s,]+/g, ' ').trim();
  const value = plain(clean(text));
  return !!value && WORDS[kind].some(word => plain(word) === value);
}

export function commandIn(text) {
  return ['save', 'skip', 'repeat', 'back', 'pause', 'finish'].find(kind => isBare(text, kind));
}

// "No, only the cupboard" replaces what was shown instead of adding to it.
export const startsWithNo = text => WORDS.reject.includes(firstWord(String(text)));
// Words that take the shown value back: "no ...", "not the cupboard, ...", "sorry, I meant ...".
export const replaces = text => startsWithNo(text) || CORRECTING.test(String(text)) || /^not\b/i.test(String(text).trim()) ||
  /\bi meant\b/i.test(String(text));

const donePattern = () => '(^|' + BOUNDARY + ')(' + WORDS.done.map(escapeRe).join('|') + ')[\\s.।!]*$';
const straight = text => String(text).replace(/’/g, "'"); // phones type a curly apostrophe
export const hasDone = text => new RegExp(donePattern(), 'i').test(straight(text));
export const stripDone = text => straight(text).replace(new RegExp('[\\s,.।]*' + donePattern(), 'i'), '').trim();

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
addWords('seventeen nineteen forty fifty sixty seventy eighty ninety', [17, 19, 40, 50, 60, 70, 80, 90]);
addWords('तेरह चौदह पंद्रह पन्द्रह सोलह सत्रह अठारह बीस पच्चीस तीस चालीस पचास', [13, 14, 15, 15, 16, 17, 18, 20, 25, 30, 40, 50]);
addWords('તેર ચૌદ પંદર સોળ સત્તર અઢાર વીસ પચ્ચીસ ત્રીસ ચાલીસ પચાસ', [13, 14, 15, 16, 17, 18, 20, 25, 30, 40, 50]);
addWords('तेरा चौदा पंधरा सोळा सतरा अठरा वीस पंचवीस चाळीस पन्नास', [13, 14, 15, 16, 17, 18, 20, 25, 40, 50]);
addWords('ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಇಪ್ಪತ್ತು ಇಪ್ಪತ್ತೈದು ಮೂವತ್ತು', [13, 14, 15, 20, 25, 30]);

const YEAR = '(?:years?|yrs?|વર્ષ|વરસ|साल|वर्ष|वर्षं|वर्षे|ವರ್ಷ)';
const MONTH = '(?:months?|મહિના|महीने|महीना|महिने|महिना|ತಿಂಗಳು)';
const WEEK = '(?:weeks?|हफ़्ते|हफ्ते|सप्ताह|અઠવાડિયા|आठवडे|ವಾರ)';
const DAY = '(?:days?|दिन|દિવસ|दिवस|ದಿನ)';
// A limit or a span is not a number of years: ask for the number.
const NOT_A_PERIOD = /\b(less than|fewer than|not even|under|below|up ?to)\s+\d|\bbetween\s+\d+\s+(and|to)\s+\d|(?<!कम )से कम|થી ઓછ|पेक्षा कमी|ಕ್ಕಿಂತ ಕಡಿಮೆ/i;
const NOT_FOREVER = /\b(not|never)\b[^,.;]*(permanent|forever|life ?long)/i;
const RANGE = new RegExp('\\d+\\s*(?:-|to|or|થી|કે|से|या|ते|किंवा)\\s*\\d+\\s*(?:' + YEAR + '|' + MONTH + ')', 'i');
const FOREVER = /forever|permanent|life ?long|never (delete|destroy|throw)|always keep|કાયમ|हमेशा|कायम|ಶಾಶ್ವತ|ಯಾವಾಗಲೂ ಇಡ/i;

const numbered = text => asciiDigits(text).toLowerCase()
  .replace(/\bhalf (a|an) year\b/g, '6 months').replace(/\ba year and a half\b/g, '18 months')
  .replace(/\ba year\b/g, '1 year').replace(/(?<=ty)-(?=[a-z])/g, ' ').split(/\s+/).map(word => {
    const bare = word.replace(/[.,;:!?।]+$/, '');
    return Object.hasOwn(NUM, bare) ? String(NUM[bare]) + word.slice(bare.length) : word;
  }).join(' ')
  .replace(/\b([2-9]0) ([1-9])(?![\d.])/g, (all, tens, one) => String(Number(tens) + Number(one))) // "twenty five"
  .replace(/\b(\d+) and (a )?half\b/g, (all, whole) => String(Number(whole) + 0.5))
  .replace(/\bnot \d+(\.\d+)?( years?)?/g, ' '); // "not three, five"

// Every different period named, in years. "Five years, now one year" gives two, so the app asks which.
export function periodsIn(text) {
  const words = numbered(text);
  const found = [...words.matchAll(new RegExp('(\\d+(?:\\.\\d+)?)\\s*-?\\s*' + YEAR, 'gi'))].map(m => Number(m[1]));
  for (const [unit, per] of [[MONTH, 12], [WEEK, 52], [DAY, 365]]) {
    for (const match of words.matchAll(new RegExp('(\\d+)\\s*-?\\s*' + unit, 'gi'))) found.push(Number(match[1]) / per);
  }
  return [...new Set(found)];
}

// The answer to "how many years": one period, a bare number, or "permanent". Null means ask again.
export function yearsValue(text) {
  const words = numbered(text);
  if (RANGE.test(words) || NOT_A_PERIOD.test(words)) return null;
  const periods = periodsIn(text);
  const parts = words.split(/\s+/).map(word => word.replace(/[.,;:!?।]+$/, '')).filter(Boolean);
  const numbers = parts.filter(word => /^\d+(\.\d+)?$/.test(word) && Number(word) < 150); // 2019 is a year, not a period
  // "one year in the ward then ten in the store": a second number is a second period, so ask again.
  if (periods.length) return periods.length === 1 && new Set(numbers.map(Number)).size <= 1 ? periods[0] : null;
  if (parts.length <= 3 && numbers.length === 1 && !/\b(from|since)\b/i.test(words)) return Number(numbers[0]);
  return FOREVER.test(text) && !NOT_FOREVER.test(plainNot(text)) ? 'permanent' : null;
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

const NEGATIONS = ['no', 'not', 'never', 'nothing', 'without', 'dont', 'neither', 'nor', 'none', 'નથી', 'નહીં', 'નહિ', 'नहीं', 'नही', 'नाही', 'ಇಲ್ಲ'];
const JOINTS = /[,.;।!?]|\s(?:and|but|then|અને|પણ|और|लेकिन|आणि|पण|ಮತ್ತು)\s/i;

// Every listed value named in a part of the answer that does not say "not". The rest of a story is skipped.
export function pickedValues(text, choices) {
  const parts = plainNot(joined(text))
    .replace(/\bnot only\b/gi, 'also')
    .replace(/\boutside (lab|test)s?( reports?)?/gi, ' ') // the name of a record, not a place
    .replace(/\b(patient|case|claim)s?\s+(case\s+)?(files?|papers?)\b/gi, ' ') // so is this
    .replace(/\b(in|on) the bills?\b/gi, ' ')
    .split(JOINTS)
    .filter(part => !NEGATIONS.some(word => hasForm(part, word)) && !part.match(NO_SUFFIX));
  const found = new Set(parts.flatMap(part => [...namedIn(part, choices)]));
  return choices.filter(choice => found.has(choice.id)).map(choice => choice.id);
}

// Whole answers that mean yes or no for one question only, from the wording review. Only the whole answer
// counts: the same words inside a longer sentence are asked again.
const SAID_FOR = {
  locked: {
    yes: ['it has a password', 'you need a password to open it', 'पासवर्ड है', 'इसे खोलने के लिए पासवर्ड डालना पड़ता है',
      'પાસવર્ડ છે', 'ખોલવા માટે પાસવર્ડ નાખવો પડે છે', 'पासवर्ड आहे', 'उघडायला पासवर्ड टाकावा लागतो', 'ಪಾಸ್‌ವರ್ಡ್ ಇದೆ'],
    no: ['it is open', 'the cupboard is open', 'we leave it unlocked', 'it stays open', 'खुला रहता है', 'ખુલ્લું રહે છે',
      'उघडं असतं', 'ತೆರೆದೇ ಇರುತ್ತದೆ']
  },
  named: {
    no: ['any staff can access it', 'anyone on shift can open it', 'anyone can see it', 'anyone can open it',
      'कोई भी देख सकता है', 'स्टाफ में से कोई भी खोल सकता है', 'કોઈ પણ જોઈ શકે છે', 'સ્ટાફમાંથી કોઈ પણ ખોલી શકે છે',
      'कोणीही पाहू शकतं', 'स्टाफपैकी कुणीही उघडू शकतं', 'ಯಾರು ಬೇಕಾದರೂ ನೋಡಬಹುದು', 'ಸಿಬ್ಬಂದಿಯಲ್ಲಿ ಯಾರು ಬೇಕಾದರೂ ತೆರೆಯಬಹುದು']
  },
  outside: {
    yes: ['our software vendor can see it', 'support can view the screen remotely'],
    no: ['nobody', 'nobody outside', 'nobody outside gets a copy']
  }
};
// "Sometimes" answers "does it go outside?", but not "is it locked?".
const NEVER_SOMETIMES = ['locked', 'named', 'destroyed', 'agreement'];
const asSaid = text => clean(text).normalize('NFC').toLowerCase().replace(/[\u200c\u200d.,!?।]/g, '').replace(/\s+/g, ' ');

function wholeAnswer(key, text) {
  const said = asSaid(text);
  return ['yes', 'no'].find(value => SAID_FOR[key]?.[value]?.some(phrase => asSaid(phrase) === said));
}

// One place that decides what an utterance means for a question.
export function interpret(question, rawText) {
  const text = clean(stripDone(rawText));
  if (!text || isBare(text, 'filler')) return { kind: 'empty', text };
  const command = commandIn(text);
  if (command) return { kind: command, text };
  if (question.type === 'yes-no') {
    const whole = wholeAnswer(question.key, text);
    if (whole) return { kind: 'answer', text, choice: whole };
    const { value } = ynDetail(text, question.own);
    if (value === 'unsure') return { kind: 'unsure', text };
    if (value === 'yes' && NEVER_SOMETIMES.includes(question.key) && /\bsometimes\b/i.test(text) &&
      !/^yes\b/i.test(text)) return { kind: 'notUnderstood', text };
    return value ? { kind: 'answer', text, choice: value } : { kind: 'notUnderstood', text };
  }
  if (NOT_SURE.test(text) && text.split(/\s+/).length <= 6) return { kind: 'unsure', text };
  if (question.type === 'text') return { kind: 'answer', text, choice: '' }; // Walk through: the words are the answer
  const value = question.type === 'years' ? yearsValue(text) : pickedValues(text, options[question.options]);
  const found = Array.isArray(value) ? value.length > 0 : value !== null;
  return found ? { kind: 'answer', text, choice: '', value } : { kind: 'notUnderstood', text };
}
