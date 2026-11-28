// The question sheets. The app runs whichever sheet is chosen.
// "Audit" (here): every question captures one fixed value: yes or no, a number of years, or items from a short list.
// A record is one kind of paper or file a department handles; each record gets the same questions.
// "Walk through" (walk.mjs): open questions, answered in the person's own words.
import { walkPack } from './walk.mjs';
import { addedForms, reviewedDetails } from './words.mjs';

// `reviewed` turns true only after a person who reads the language has checked the wording.
export const languages = {
  en: { name: 'English', english: 'English', locale: 'en-IN', intro: 'Answer while you work.', reviewed: true },
  gu: { name: 'ગુજરાતી', english: 'Gujarati', locale: 'gu-IN', intro: 'હોસ્પિટલમાં કામ કરતા કરતા જવાબ આપો.', reviewed: true },
  hi: { name: 'हिन्दी', english: 'Hindi', locale: 'hi-IN', intro: 'अस्पताल में काम करते-करते जवाब दीजिए।', reviewed: true },
  mr: { name: 'मराठी', english: 'Marathi', locale: 'mr-IN', intro: 'हॉस्पिटलमध्ये काम करता करता उत्तर द्या.', reviewed: true },
  kn: { name: 'ಕನ್ನಡ', english: 'Kannada', locale: 'kn-IN', intro: 'ಆಸ್ಪತ್ರೆಯಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತಲೇ ಉತ್ತರ ಕೊಡಿ.', reviewed: false }
};

export const departments = {
  pharmacy: 'Pharmacy',
  lab: 'Laboratory',
  records: 'Medical records',
  billing: 'Billing & insurance',
  opd: 'OPD / Nursing'
};

const localized = (en, gu, hi, mr, kn) => ({ en, gu, hi, mr, kn });
const record = (id, department, name, spoken) => ({ id, department, name, spoken });

export const records = [
  record('h1', 'pharmacy', 'Schedule H1 register',
    localized('H1 register', 'H1 register', 'H1 register', 'H1 register', 'H1 register')),
  record('rx', 'pharmacy', 'Prescriptions',
    localized('prescriptions', 'prescription', 'prescription', 'prescription', 'prescription')),
  record('lab', 'lab', 'Lab reports',
    localized('lab reports', 'lab report', 'lab report', 'lab report', 'lab report')),
  record('outlab', 'lab', 'Outsourced tests and reports',
    localized('outside test reports', 'બહારની labના test report', 'बाहर की lab की test report',
      'बाहेरच्या lab चे test report', 'ಹೊರಗಿನ lab test report')),
  record('case', 'records', 'Patient case files and discharge summaries',
    localized('patient case files', 'patient file', 'patient file', 'patient file', 'patient file')),
  record('bill', 'billing', 'Billing and payment records',
    localized('bills', 'bill', 'bill', 'bill', 'bill')),
  record('claim', 'billing', 'Insurance / TPA claim records',
    localized('insurance claim papers', 'insurance claim', 'insurance claim', 'insurance claim', 'insurance claim')),
  record('opd', 'opd', 'OPD registration and nursing notes',
    localized('OPD notes', 'OPD notes', 'OPD notes', 'OPD notes', 'OPD notes')),
  record('abha', 'opd', 'ABHA-linked OPD records',
    localized('ABHA records', 'ABHA record', 'ABHA record', 'ABHA record', 'ABHA record'))
];

// The fixed values a spoken answer is reduced to. `forms` are words staff use, in any of the five languages.
const option = (id, label, forms) => ({ id, label, forms: [...new Set([...forms, ...(addedForms[id] || [])])] });

export const options = {
  details: [
    option('contact', localized('Name or contact', 'નામ કે સંપર્કની વિગતો', 'नाम या संपर्क की जानकारी', 'नाव किंवा संपर्काची माहिती', 'ಹೆಸರು ಅಥವಾ ಸಂಪರ್ಕ ವಿವರ'),
      ['name', 'names', 'address', 'phone number', 'mobile number', 'contact', 'age', 'gender',
        'નામ', 'સરનામું', 'સરનામા', 'ફોન નંબર', 'મોબાઇલ નંબર', 'ઉંમર',
        'नाम', 'पता', 'फोन नंबर', 'फ़ोन नंबर', 'मोबाइल नंबर', 'उम्र', 'नाव', 'पत्ता', 'वय',
        'ಹೆಸರು', 'ವಿಳಾಸ', 'ಫೋನ್ ನಂಬರ್', 'ವಯಸ್ಸು']),
    option('medical', localized('Medical details', 'બીમારી અને સારવારની વિગતો', 'बीमारी और इलाज की जानकारी', 'आजार आणि उपचारांची माहिती', 'ಕಾಯಿಲೆ ಮತ್ತು ಚಿಕಿತ್ಸೆಯ ವಿವರಗಳು'),
      ['medicine name', 'drug name', 'name of the medicine', 'medicine', 'medicines', 'medical', 'drug', 'drugs', 'dose', 'diagnosis', 'disease', 'illness', 'report', 'reports',
        'test', 'tests', 'result', 'results', 'treatment', 'history',
        'દવા', 'રોગ', 'બીમારી', 'રિપોર્ટ', 'ટેસ્ટ', 'સારવાર', 'નિદાન',
        'दवा', 'दवाई', 'बीमारी', 'रोग', 'रिपोर्ट', 'जांच', 'जाँच', 'इलाज', 'औषध', 'आजार', 'निदान', 'तपासणी', 'उपचार',
        'ಔಷಧ', 'ರೋಗ', 'ವರದಿ', 'ಪರೀಕ್ಷೆ', 'ಚಿಕಿತ್ಸೆ']),
    option('idnumber', localized('ID number', 'ID નંબર', 'ID नंबर', 'ID नंबर', 'ID ನಂಬರ್'),
      ['aadhaar', 'aadhar', 'abha', 'id', 'id number', 'uhid', 'mrd number', 'registration number', 'pan card',
        'આધાર', 'આભા', 'આઈડી', 'आधार', 'आभा', 'आईडी', 'ಆಧಾರ್', 'ಆಭಾ']),
    option('payment', localized('Payment', 'પેમેન્ટ', 'पेमेंट', 'पेमेंट', 'ಪೇಮೆಂಟ್'),
      ['payment', 'payments', 'bill', 'amount', 'money', 'fee', 'fees', 'charges', 'bank', 'upi', 'card', 'insurance',
        'પૈસા', 'બિલ', 'પેમેન્ટ', 'ફી', 'पैसा', 'पैसे', 'भुगतान', 'बिल', 'फीस', 'पेमेंट', 'ಹಣ', 'ಬಿಲ್', 'ಪಾವತಿ'])
  ],
  places: [
    option('file', localized('File or cupboard', 'ફાઇલ કે કબાટ', 'फ़ाइल या अलमारी', 'फाईल किंवा कपाट', 'ಫೈಲ್ ಅಥವಾ ಕಪಾಟು'),
      ['file', 'files', 'folder', 'paper', 'papers', 'cupboard', 'almirah', 'almira', 'rack', 'drawer', 'shelf', 'box',
        'counter', 'ફાઇલ', 'ફાઈલ', 'કબાટ', 'અલમારી', 'કાગળ',
        'फ़ाइल', 'फाइल', 'अलमारी', 'काग़ज़', 'कागज', 'दराज', 'फाईल', 'कपाट', 'कागद',
        'ಫೈಲ್', 'ಕಪಾಟ', 'ಬೀರು', 'ಕಾಗದ']),
    option('room', localized('Record room', 'રેકોર્ડ રૂમ', 'रिकॉर्ड रूम', 'रेकॉर्ड रूम', 'ರೆಕಾರ್ಡ್ ರೂಮ್'),
      ['record room', 'records room', 'store room', 'storeroom', 'mrd',
        'રેકોર્ડ રૂમ', 'સ્ટોર રૂમ', 'रिकॉर्ड रूम', 'स्टोर रूम', 'रेकॉर्ड रूम', 'ರೆಕಾರ್ಡ್ ರೂಮ್']),
    option('computer', localized('Computer', 'કમ્પ્યુટર', 'कंप्यूटर', 'कॉम्प्युटर', 'ಕಂಪ್ಯೂಟರ್'),
      ['computer', 'pc', 'laptop', 'software', 'system', 'server', 'backup', 'pendrive', 'pen drive', 'hard disk',
        'કમ્પ્યુટર', 'કમ્પ્યૂટર', 'સિસ્ટમ', 'સર્વર', 'कंप्यूटर', 'कम्प्यूटर', 'सिस्टम', 'सर्वर', 'संगणक',
        'ಕಂಪ್ಯೂಟರ್', 'ಸರ್ವರ್']),
    option('phone', localized('Phone', 'ફોન', 'फ़ोन', 'फोन', 'ಫೋನ್'),
      ['phone', 'phones', 'mobile', 'whatsapp', 'ફોન', 'મોબાઇલ', 'મોબાઈલ', 'વોટ્સએપ',
        'फ़ोन', 'फोन', 'मोबाइल', 'व्हाट्सएप', 'व्हाट्सऐप', 'व्हॉट्सॲप', 'ಫೋನ್', 'ಮೊಬೈಲ್', 'ವಾಟ್ಸಾಪ್']),
    option('outside', localized('Cloud or outside', 'Cloud કે હોસ્પિટલની બહાર', 'Cloud या अस्पताल के बाहर', 'Cloud किंवा हॉस्पिटलबाहेर', 'Cloud ಅಥವಾ ಆಸ್ಪತ್ರೆಯ ಹೊರಗೆ'),
      ['cloud', 'vendor', 'godown', 'warehouse', 'outside', 'google drive',
        'ક્લાઉડ', 'વેન્ડર', 'ગોડાઉન', 'બહાર', 'क्लाउड', 'वेंडर', 'गोदाम', 'बाहर', 'बाहेर', 'व्हेंडर',
        'ಕ್ಲೌಡ್', 'ವೆಂಡರ್', 'ಹೊರಗೆ'])
  ]
};

export const unitLabels = {
  years: localized('years', 'વર્ષ', 'साल', 'वर्षं', 'ವರ್ಷ'),
  months: localized('months', 'મહિના', 'महीने', 'महिने', 'ತಿಂಗಳು'),
  permanent: localized('Permanently', 'કાયમ', 'हमेशा', 'कायम', 'ಯಾವಾಗಲೂ ಇಡುತ್ತೇವೆ')
};

const detailsPrompt = (name, id) => ({ ...localized(
  `What patient details are in the ${name.en}?`,
  `${name.gu}માં દર્દીની કઈ વિગતો હોય છે?`,
  `${name.hi} में मरीज़ की कौन-सी जानकारी होती है?`,
  `${name.mr} मध्ये रुग्णाची कोणती माहिती असते?`,
  `${name.kn}‌ನಲ್ಲಿ ರೋಗಿಯ ಯಾವ ಮಾಹಿತಿ ಇರುತ್ತದೆ?`
), ...reviewedDetails[id] }); // reviewed wording wins over the shared pattern

// Asked for every record, in this order. The first one names the record; the rest say "this".
const template = [
  { key: 'details', field: 'Patient details', type: 'pick', options: 'details' },
  { key: 'places', field: 'Where kept', type: 'pick', options: 'places', prompts: localized(
    'Where do you keep it? Name all places.',
    'આ ક્યાં રાખો છો? બધી જગ્યા કહો.',
    'इसे कहाँ रखते हैं? सारी जगहें बताइए।',
    'हे कुठे ठेवता? सगळ्या जागा सांगा.',
    'ಇದನ್ನು ಎಲ್ಲೆಲ್ಲಿ ಇಡ್ತೀರಿ? ಎಲ್ಲ ಜಾಗಗಳನ್ನೂ ಹೇಳಿ.') },
  { key: 'locked', field: 'Locked or password', type: 'yes-no', prompts: localized(
    'Is this kept locked or behind a password?',
    'આને તાળું મારીને રાખો છો કે પછી એને ખોલવા password જોઈએ છે?',
    'क्या इसे ताला लगाकर रखते हैं या इसे खोलने के लिए password लगता है?',
    'हे कुलूप लावून ठेवता का, किंवा उघडायला password लागतो का?',
    'ಇದಕ್ಕೆ ಬೀಗ ಹಾಕಿಡ್ತೀರಾ ಅಥವಾ ಇದನ್ನು ತೆರೆಯಲು password ಬೇಕಾ?') },
  { key: 'named', field: 'Named people only', type: 'yes-no', prompts: localized(
    'Can only named people open this?',
    'આ ખોલવાની પરવાનગી અમુક લોકોને જ છે?',
    'क्या इसे खोलने की इजाज़त सिर्फ़ कुछ तय लोगों को है?',
    'हे उघडायची परवानगी फक्त ठरावीक लोकांनाच आहे का?',
    'ಇದನ್ನು ತೆರೆಯಲು ಅನುಮತಿ ಕೊಟ್ಟವರಿಗೆ ಮಾತ್ರ ಅವಕಾಶ ಇದೆಯಾ?') },
  { key: 'whatsapp', field: 'On WhatsApp', type: 'yes-no', prompts: localized(
    'Does any of this go on WhatsApp?',
    'શું આમાંથી કંઈ WhatsApp પર જાય છે?',
    'क्या इसमें से कुछ WhatsApp पर जाता है?',
    'यातलं काही WhatsApp वर जातं का?',
    'ಇದರಲ್ಲಿ ಏನಾದರೂ WhatsApp‌ನಲ್ಲಿ ಹೋಗುತ್ತದೆಯೇ?') },
  { key: 'outside', field: 'Goes outside the hospital', type: 'yes-no', prompts: localized(
    'Does anyone outside the hospital get this?',
    'શું હોસ્પિટલની બહાર કોઈને આ મળે છે?',
    'क्या अस्पताल के बाहर किसी को यह मिलता है?',
    'हॉस्पिटलच्या बाहेर कुणाला हे मिळतं का?',
    'ಆಸ್ಪತ್ರೆಯ ಹೊರಗಿನ ಯಾರಿಗಾದರೂ ಇದು ಸಿಗುತ್ತಾ?'),
  followup: { key: 'agreement', field: 'Written agreement', type: 'yes-no', prompts: localized(
    'Is there a written agreement with them?',
    'તેમની સાથે લેખિત કરાર છે?',
    'क्या उनके साथ लिखित समझौता है?',
    'त्यांच्याशी लेखी करार आहे का?',
    'ಅವರ ಜೊತೆ ಲಿಖಿತ ಒಪ್ಪಂದ ಇದೆಯಾ?') } },
  { key: 'years', field: 'Years kept', type: 'years', prompts: localized(
    'How many years do you keep this?',
    'આ કેટલાં વરસ રાખો છો?',
    'इसे कितने साल रखते हैं?',
    'हे किती वर्षं ठेवता?',
    'ಇದನ್ನು ಎಷ್ಟು ವರ್ಷ ಇಡುತ್ತೀರಿ?') },
  { key: 'destroyed', field: 'Destroyed afterwards', type: 'yes-no', prompts: localized(
    'After that, is it destroyed or deleted?',
    'એ પછી કાગળની કોપીનો નાશ કરો છો કે digital copy delete કરો છો?',
    'उसके बाद काग़ज़ वाली कॉपी नष्ट कर देते हैं या digital copy delete कर देते हैं?',
    'त्यानंतर कागदी प्रत नष्ट करता का, किंवा digital copy delete करता का?',
    'ಆಮೇಲೆ ಕಾಗದದ ಪ್ರತಿ ಇದ್ದರೆ ಅದನ್ನು ನಾಶ ಮಾಡ್ತೀರಾ ಅಥವಾ digital copy ಇದ್ದರೆ delete ಮಾಡ್ತೀರಾ?') }
];

// `id` names the answer, `line` names the spoken wording (shared by all records except the first question).
function build(item, owner) {
  const first = item.key === 'details';
  return {
    id: `${owner.id}-${item.key}`,
    key: item.key,
    line: first ? `details-${owner.id}` : item.key,
    recordId: owner.id,
    record: owner.name,
    department: owner.department,
    field: item.field,
    type: item.type,
    options: item.options,
    prompts: first ? detailsPrompt(owner.spoken, owner.id) : item.prompts,
    followups: item.followup ? { yes: [build(item.followup, owner)] } : {}
  };
}

export const pack = records.flatMap(owner => template.map(item => build(item, owner)));

export const packVersion = 'Hospital discovery 2.0';

export const packs = { audit: pack, walk: walkPack };

export const sheets = {
  audit: { name: 'Audit', note: 'Short fixed answers. Finds answers that don’t agree.' },
  walk: { name: 'Walk through', note: 'Describe the work in your own words.' }
};

export const answerLabels = localized(
  ['Yes', 'No', 'Unsure', 'Skip'],
  ['હા', 'ના', 'ખબર નથી', 'છોડી દો'],
  ['हाँ', 'नहीं', 'पता नहीं', 'छोड़ दें'],
  ['हो', 'नाही', 'माहीत नाही', 'सोडा'],
  ['ಹೌದು', 'ಇಲ್ಲ', 'ಗೊತ್ತಿಲ್ಲ', 'ಬಿಡಿ']
);

export const voiceHelp = localized(
  'Speak, then stop. If it heard wrong, say “no”. You can also say “skip”, “repeat”, “back” or “pause”.',
  'જવાબ બોલીને થોડી વાર રોકાઓ. ઍપે ખોટું સાંભળ્યું હોય તો “ના” કહો. “આગળ”, “ફરી”, “પાછળ” કે “થોભો” પણ કહી શકો.',
  'बोलिए और रुकिए। गलत सुना हो तो “नहीं” कहें। “आगे”, “दोबारा”, “पीछे” या “रुको” भी कह सकते हैं।',
  'बोला आणि थांबा. चुकीचं ऐकलं असेल तर “नाही” म्हणा. “पुढे”, “पुन्हा”, “मागे” किंवा “थांबा” असंही म्हणू शकता.',
  'ನಿಮ್ಮ ಉತ್ತರ ಹೇಳಿ, ಆಮೇಲೆ ಸ್ವಲ್ಪ ಸುಮ್ಮನಿರಿ. ಆ್ಯಪ್ ತಪ್ಪಾಗಿ ಕೇಳಿಸಿಕೊಂಡರೆ “ಇಲ್ಲ” ಅಂತ ಹೇಳಿ. “ಮುಂದೆ”, “ಮತ್ತೆ”, “ಹಿಂದೆ” ಅಥವಾ “ನಿಲ್ಲಿ” ಅಂತಲೂ ಹೇಳಬಹುದು.'
);

// Said when an answer did not contain the value the question asks for.
export const retryPrompts = {
  pick: localized(
    'Say yes, no, or not sure.',
    '“હા”, “ના” કે “ખબર નથી” એમ કહો.',
    'हाँ, नहीं या पता नहीं बोलिए।',
    'हो, नाही, किंवा माहीत नाही म्हणा.',
    'ಹೌದು, ಇಲ್ಲ, ಅಥವಾ ಗೊತ್ತಿಲ್ಲ ಎಂದು ಹೇಳಿ.'),
  'say-number': localized(
    'Just the number of years, please.',
    'ફક્ત કેટલાં વરસ, એ કહો.',
    'बस कितने साल रखते हैं, इतना बताइए।',
    'किती वर्षं ठेवता, एवढंच सांगा.',
    'ಎಷ್ಟು ವರ್ಷ ಅಂತ ಮಾತ್ರ ಹೇಳಿ.'),
  'say-places': localized(
    'Please name the places: file, record room, computer, phone, or outside.',
    'જ્યાં જ્યાં રાખો છો એ બધી જગ્યા કહો. ફાઇલમાં, રેકોર્ડ રૂમમાં, કમ્પ્યુટર પર, ફોનમાં કે હોસ્પિટલની બહાર?',
    'जहाँ-जहाँ रखते हैं, वो जगहें बताइए। फ़ाइल में, रिकॉर्ड रूम में, कंप्यूटर पर, फ़ोन पर या अस्पताल के बाहर?',
    'जिथे जिथे ठेवता त्या सगळ्या जागा सांगा. फाईलमध्ये, रेकॉर्ड रूममध्ये, कॉम्प्युटरवर, फोनवर की हॉस्पिटलबाहेर?',
    'ಎಲ್ಲೆಲ್ಲಿ ಇಡ್ತೀರಿ ಅಂತ ಹೇಳಿ. ಫೈಲ್‌ನಲ್ಲಿ, ರೆಕಾರ್ಡ್ ರೂಮಿನಲ್ಲಿ, ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲಿ, ಫೋನ್‌ನಲ್ಲಿ ಅಥವಾ ಆಸ್ಪತ್ರೆಯ ಹೊರಗೆ.'),
  'say-details': localized(
    'Please name them: name, medical details, ID number, or payment.',
    'આમાં શું નોંધેલું હોય છે? નામ, બીમારી કે સારવારની વિગતો, ID નંબર કે પેમેન્ટની વિગતો?',
    'इनमें से क्या दर्ज होता है? नाम, इलाज की जानकारी, ID नंबर या पेमेंट की जानकारी?',
    'यात काय नोंदलेलं असतं? नाव, आजार किंवा उपचारांची माहिती, ID नंबर की पेमेंटची माहिती?',
    'ಯಾವ ವಿವರಗಳಿವೆ ಅಂತ ಹೇಳಿ. ಉದಾಹರಣೆಗೆ ಹೆಸರು, ಕಾಯಿಲೆ ಅಥವಾ ಚಿಕಿತ್ಸೆಯ ವಿವರ, ID ನಂಬರ್ ಅಥವಾ ಪೇಮೆಂಟ್ ವಿವರ.')
};

const againPrompt = localized(
  'Please say it again.',
  'ફરી એક વાર બોલો.',
  'फिर से बोलिए।',
  'पुन्हा सांगा.',
  'ಮತ್ತೊಮ್ಮೆ ಹೇಳಿ.'
);

const pausedPrompt = localized(
  'Paused. Press Resume to continue.',
  'ઇન્ટરવ્યૂ હમણાં રોકેલો છે. ફરી શરૂ કરવા Resume દબાવો.',
  'अभी इंटरव्यू रुका हुआ है। आगे बढ़ने के लिए Resume दबाइए।',
  'मुलाखत थांबवली आहे. पुढे सुरू करण्यासाठी Resume दाबा.',
  'ಸದ್ಯಕ್ಕೆ ಸಂದರ್ಶನ ನಿಲ್ಲಿಸಿದ್ದೇವೆ. ಮುಂದುವರಿಸಲು Resume ಬಟನ್ ಒತ್ತಿ.'
);

const donePrompt = localized(
  'That is all. Look through your answers, then press Check my answers.',
  'પૂરું થયું. તમારા જવાબ જોઈ લો, પછી Check my answers દબાવો.',
  'पूरा हो गया। अपने जवाब देख लीजिए, फिर Check my answers दबाइए।',
  'एवढंच. तुमची उत्तरं एकदा पाहून घ्या, मग Check my answers दाबा.',
  'ಮುಗಿಯಿತು. ನಿಮ್ಮ ಉತ್ತರಗಳನ್ನು ನೋಡಿ, ನಂತರ Check my answers ಒತ್ತಿ.'
);

// Every sentence the app says aloud, by key. tools/make_audio.py records exactly these.
export function spokenLines(lang) {
  const lines = {
    intro: languages[lang].intro,
    again: againPrompt[lang],
    paused: pausedPrompt[lang],
    done: donePrompt[lang]
  };
  for (const [key, text] of Object.entries(retryPrompts)) lines[key] = text[lang];
  for (const item of Object.values(packs).flat()) {
    lines[item.line] = item.prompts[lang];
    for (const followup of Object.values(item.followups).flat()) lines[followup.line] = followup.prompts[lang];
  }
  return lines;
}
