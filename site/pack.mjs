export const languages = {
  gu: { name: 'ગુજરાતી', english: 'Gujarati', locale: 'gu-IN', intro: 'હોસ્પિટલમાં કામ કરતા કરતા જવાબ આપો.' },
  hi: { name: 'हिन्दी', english: 'Hindi', locale: 'hi-IN', intro: 'अस्पताल में काम करते-करते जवाब दीजिए।' },
  mr: { name: 'मराठी', english: 'Marathi', locale: 'mr-IN', intro: 'हॉस्पिटलमध्ये काम करता करता उत्तर द्या.' },
  kn: { name: 'ಕನ್ನಡ', english: 'Kannada', locale: 'kn-IN', intro: 'ಆಸ್ಪತ್ರೆಯಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತಲೇ ಉತ್ತರ ಕೊಡಿ.' }
};

export const departments = {
  pharmacy: 'Pharmacy',
  lab: 'Laboratory',
  records: 'Medical records',
  billing: 'Billing & insurance',
  opd: 'OPD / Nursing'
};

const localized = (en, gu, hi, mr, kn) => ({ en, gu, hi, mr, kn });
const question = (id, department, record, field, type, prompts, followups = {}) => ({
  id, department, record, field, type, prompts, followups
});
const afterYes = (id, field, prompts) => ({ yes: [{ id, field, prompts, type: 'text' }] });

export const pack = [
  question('H1', 'pharmacy', 'Schedule H1 register', 'Retention period', 'text', localized(
    'How many years do you keep the H1 register?',
    'H1 register કેટલાં વરસ રાખો છો?',
    'H1 register कितने साल रखते हैं?',
    'H1 register किती वर्षं ठेवता?',
    'H1 register ಎಷ್ಟು ವರ್ಷ ಇಡುತ್ತೀರಿ?'
  ), { answered: [
    { id: 'H1a', field: 'Retention start', type: 'text', prompts: localized(
      'When does that period start for the H1 register?',
      'H1 register માટે એ સમય ક્યારથી ગણો છો?',
      'H1 register के लिए यह समय कब से गिनते हैं?',
      'H1 register साठी हा काळ कधीपासून मोजता?',
      'H1 register‌ಗೆ ಆ ಅವಧಿಯನ್ನು ಯಾವಾಗಿನಿಂದ ಎಣಿಸುತ್ತೀರಿ?'
    ) }
  ] }),
  question('H2', 'pharmacy', 'Schedule H1 register', 'Storage and access', 'text', localized(
    'Where is the H1 register kept, and who can open it?',
    'H1 register ક્યાં રાખો છો અને કોણ જોઈ શકે?',
    'H1 register कहाँ रखते हैं और कौन देख सकता है?',
    'H1 register कुठे ठेवता आणि तो कोण पाहू शकतं?',
    'H1 register ಎಲ್ಲಿಡುತ್ತೀರಿ ಮತ್ತು ಯಾರು ನೋಡಬಹುದು?'
  )),
  question('H3', 'pharmacy', 'Prescriptions', 'Copies and locations', 'text', localized(
    'After dispensing, where do the paper and digital copies of the prescription go?',
    'દવા આપ્યા પછી prescriptionની કાગળની અને digital copy ક્યાં જાય છે?',
    'दवा देने के बाद prescription की काग़ज़ वाली और digital copy कहाँ जाती है?',
    'औषध दिल्यावर prescription ची कागदी आणि digital copy कुठे जाते?',
    'ಔಷಧ ಕೊಟ್ಟ ಮೇಲೆ prescription‌ನ ಕಾಗದದ ಮತ್ತು digital copy ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತವೆ?'
  )),
  question('H4', 'pharmacy', 'Prescriptions', 'WhatsApp use', 'yes-no', localized(
    'Do prescriptions come in or go out on WhatsApp?',
    'Prescription WhatsApp પર આવે છે કે મોકલો છો?',
    'क्या prescription WhatsApp पर आते हैं या भेजते हैं?',
    'Prescription WhatsApp वर येतात किंवा पाठवता का?',
    'Prescription WhatsApp‌ನಲ್ಲಿ ಬರುತ್ತದೆಯೇ ಅಥವಾ ಕಳುಹಿಸುತ್ತೀರಾ?'
  ), afterYes('H4a', 'WhatsApp device and access', localized(
    'Whose phone or group is used, and who can see the copy?',
    'કોનો ફોન કે group વાપરો છો અને copy કોણ જોઈ શકે?',
    'किसका फ़ोन या group इस्तेमाल होता है और copy कौन देख सकता है?',
    'कोणाचा फोन किंवा group वापरता आणि copy कोण पाहू शकतं?',
    'ಯಾರ ಫೋನ್ ಅಥವಾ group ಬಳಸುತ್ತೀರಿ ಮತ್ತು copy ಯಾರು ನೋಡಬಹುದು?'
  ))),
  question('H5', 'lab', 'Lab reports', 'Storage and access', 'text', localized(
    'Where are lab reports saved, and who can open them?',
    'Lab report ક્યાં save કરો છો અને કોણ જોઈ શકે?',
    'Lab report कहाँ save करते हैं और कौन देख सकता है?',
    'Lab report कुठे save करता आणि तो कोण पाहू शकतं?',
    'Lab report ಎಲ್ಲಿ save ಮಾಡುತ್ತೀರಿ ಮತ್ತು ಯಾರು ನೋಡಬಹುದು?'
  )),
  question('H6', 'lab', 'Lab reports', 'Report delivery and copies', 'text', localized(
    'How do patients get their report, and where does a copy stay?',
    'દર્દીને report કેવી રીતે મળે છે અને એની copy ક્યાં રહે છે?',
    'मरीज़ को report कैसे मिलती है, और उसकी copy कहाँ रहती है?',
    'रुग्णाला report कसा मिळतो आणि त्याची copy कुठे राहते?',
    'ರೋಗಿಗೆ report ಹೇಗೆ ಸಿಗುತ್ತದೆ ಮತ್ತು ಅದರ copy ಎಲ್ಲಿ ಉಳಿಯುತ್ತದೆ?'
  )),
  question('H7', 'lab', 'Outsourced tests and reports', 'Outside lab', 'yes-no', localized(
    'Do you send any tests to an outside lab?',
    'કોઈ test બહારની labમાં મોકલો છો?',
    'क्या कोई test बाहर की lab में भेजते हैं?',
    'काही test बाहेरच्या lab मध्ये पाठवता का?',
    'ಯಾವುದಾದರೂ test ಹೊರಗಿನ lab‌ಗೆ ಕಳುಹಿಸುತ್ತೀರಾ?'
  ), afterYes('H7a', 'Outside recipient and shared data', localized(
    'Which lab gets it, and what patient details go with the test?',
    'કઈ labમાં મોકલો છો અને test સાથે દર્દીની કઈ વિગતો આપો છો?',
    'किस lab में भेजते हैं और test के साथ मरीज़ की कौन-सी जानकारी जाती है?',
    'कोणत्या lab मध्ये पाठवता आणि test सोबत रुग्णाची कोणती माहिती देता?',
    'ಯಾವ lab‌ಗೆ ಕಳುಹಿಸುತ್ತೀರಿ ಮತ್ತು test ಜೊತೆಗೆ ರೋಗಿಯ ಯಾವ ಮಾಹಿತಿ ಹೋಗುತ್ತದೆ?'
  ))),
  question('H8', 'records', 'Patient case files and discharge summaries', 'Copies, storage and access', 'text', localized(
    'After discharge, where are the patient file and discharge summary kept, and who can see them?',
    'Discharge પછી patient file અને discharge summary ક્યાં રાખો છો અને કોણ જોઈ શકે?',
    'Discharge के बाद patient file और discharge summary कहाँ रहती हैं और कौन देख सकता है?',
    'Discharge नंतर patient file आणि discharge summary कुठे ठेवता आणि कोण पाहू शकतं?',
    'Discharge ಆದ ಮೇಲೆ patient file ಮತ್ತು discharge summary ಎಲ್ಲಿಡುತ್ತೀರಿ ಮತ್ತು ಯಾರು ನೋಡಬಹುದು?'
  )),
  question('H9', 'records', 'Patient case files and discharge summaries', 'Retention and disposal', 'text', localized(
    'How long do you keep patient files, from when, and what happens after that?',
    'Patient file કેટલો સમય રાખો છો, ક્યારથી ગણો છો અને પછી તેનું શું કરો છો?',
    'Patient file कितने समय तक रखते हैं, कब से गिनते हैं और उसके बाद क्या करते हैं?',
    'Patient file किती काळ ठेवता, कधीपासून मोजता आणि मग तिचं काय करता?',
    'Patient file ಎಷ್ಟು ಕಾಲ ಇಡುತ್ತೀರಿ, ಯಾವಾಗಿನಿಂದ ಎಣಿಸುತ್ತೀರಿ ಮತ್ತು ಆಮೇಲೆ ಏನು ಮಾಡುತ್ತೀರಿ?'
  )),
  question('H10', 'records', 'Patient case files and discharge summaries', 'Off-site storage or vendor', 'yes-no', localized(
    'Do any patient files or backups stay outside the hospital or with a vendor?',
    'Patient file કે backup હોસ્પિટલની બહાર કે કોઈ vendor પાસે રહે છે?',
    'क्या कोई patient file या backup अस्पताल के बाहर या किसी vendor के पास रहता है?',
    'काही patient file किंवा backup हॉस्पिटलच्या बाहेर किंवा vendor कडे असतो का?',
    'ಯಾವುದಾದರೂ patient file ಅಥವಾ backup ಆಸ್ಪತ್ರೆಯ ಹೊರಗೆ ಅಥವಾ vendor ಬಳಿ ಇರುತ್ತದೆಯೇ?'
  ), afterYes('H10a', 'Vendor, location and retrieval', localized(
    'Where are they kept, who keeps them, and who can get them back?',
    'એ ક્યાં અને કોની પાસે રહે છે, અને પાછાં કોણ મંગાવી શકે?',
    'ये कहाँ और किसके पास रहते हैं, और इन्हें वापस कौन मँगा सकता है?',
    'ते कुठे आणि कोणाकडे असतात, आणि परत कोण मागवू शकतं?',
    'ಅವು ಎಲ್ಲಿ, ಯಾರ ಬಳಿ ಇರುತ್ತವೆ ಮತ್ತು ಯಾರು ವಾಪಸ್ ತರಿಸಬಹುದು?'
  ))),
  question('H11', 'billing', 'Billing and payment records', 'Data collected and purpose', 'text', localized(
    'What patient details do you take to make the bill?',
    'Bill બનાવવા દર્દીની કઈ વિગતો લો છો?',
    'Bill बनाने के लिए मरीज़ की कौन-सी जानकारी लेते हैं?',
    'Bill बनवताना रुग्णाची कोणती माहिती घेता?',
    'Bill ಮಾಡಲು ರೋಗಿಯ ಯಾವ ಮಾಹಿತಿ ತೆಗೆದುಕೊಳ್ಳುತ್ತೀರಿ?'
  )),
  question('H12', 'billing', 'Insurance / TPA claim records', 'Claim sharing', 'yes-no', localized(
    'Do you share patient documents with a TPA or insurer?',
    'દર્દીનાં documents TPA કે insurance companyને આપો છો?',
    'क्या मरीज़ के documents TPA या insurance company को भेजते हैं?',
    'रुग्णाची documents TPA किंवा insurance कंपनीला पाठवता का?',
    'ರೋಗಿಯ documents ಅನ್ನು TPA ಅಥವಾ insurance ಕಂಪನಿಗೆ ಕಳುಹಿಸುತ್ತೀರಾ?'
  ), afterYes('H12a', 'Claim recipient, documents and channel', localized(
    'Which documents go to whom, and how do you send them?',
    'કયા documents કોને અને કેવી રીતે મોકલો છો?',
    'कौन-से documents किसे और कैसे भेजते हैं?',
    'कोणती documents कोणाला आणि कशी पाठवता?',
    'ಯಾವ documents ಅನ್ನು ಯಾರಿಗೆ ಮತ್ತು ಹೇಗೆ ಕಳುಹಿಸುತ್ತೀರಿ?'
  ))),
  question('H13', 'billing', 'Insurance / TPA claim records', 'Copies, access and retention', 'text', localized(
    'Where do claim copies stay, who can see them, and for how long?',
    'Claimની copy ક્યાં રહે છે, કોણ જોઈ શકે અને કેટલો સમય રાખો છો?',
    'Claim की copy कहाँ रहती है, कौन देख सकता है, और कितने समय तक रखते हैं?',
    'Claim ची copy कुठे ठेवता, कोण पाहू शकतं आणि किती काळ ठेवता?',
    'Claim copy ಎಲ್ಲಿರುತ್ತದೆ, ಯಾರು ನೋಡಬಹುದು ಮತ್ತು ಎಷ್ಟು ಕಾಲ ಇಡುತ್ತೀರಿ?'
  )),
  question('H14', 'opd', 'OPD registration and nursing notes', 'Data collected and storage', 'text', localized(
    'What patient details do you write at OPD registration, and where?',
    'OPD registration વખતે દર્દીની કઈ વિગતો ક્યાં નોંધો છો?',
    'OPD registration पर मरीज़ की कौन-सी जानकारी कहाँ लिखते हैं?',
    'OPD registration वेळी रुग्णाची कोणती माहिती कुठे लिहिता?',
    'OPD registration ಸಮಯದಲ್ಲಿ ರೋಗಿಯ ಯಾವ ಮಾಹಿತಿಯನ್ನು ಎಲ್ಲಿ ಬರೆಯುತ್ತೀರಿ?'
  )),
  question('H15', 'opd', 'OPD registration and nursing notes', 'Access and handover', 'text', localized(
    'At shift change, how do you pass patient notes to the next team?',
    'Shift બદલાય ત્યારે patient notes બીજી teamને કેવી રીતે આપો છો?',
    'Shift बदलने पर patient notes अगली team को कैसे देते हैं?',
    'Shift बदलताना patient notes पुढच्या team ला कसे देता?',
    'Shift ಬದಲಾದಾಗ patient notes ಅನ್ನು ಮುಂದಿನ team‌ಗೆ ಹೇಗೆ ಕೊಡುತ್ತೀರಿ?'
  )),
  question('H16', 'opd', 'ABHA-linked OPD records', 'ABHA use', 'yes-no', localized(
    'Do you use a patient’s ABHA number at the OPD desk?',
    'OPD desk પર દર્દીનો ABHA number વાપરો છો?',
    'क्या OPD desk पर मरीज़ का ABHA number इस्तेमाल करते हैं?',
    'OPD desk वर रुग्णाचा ABHA number वापरता का?',
    'OPD desk‌ನಲ್ಲಿ ರೋಗಿಯ ABHA number ಬಳಸುತ್ತೀರಾ?'
  ), afterYes('H16a', 'ABHA purpose, link and access', localized(
    'What do you link it to, and who can see the linked record?',
    'એને શેની સાથે link કરો છો અને એ record કોણ જોઈ શકે?',
    'उसे किससे link करते हैं और जुड़ा record कौन देख सकता है?',
    'तो कशाशी link करता आणि जोडलेला record कोण पाहू शकतं?',
    'ಅದನ್ನು ಯಾವುದಕ್ಕೆ link ಮಾಡುತ್ತೀರಿ ಮತ್ತು ಆ record ಯಾರು ನೋಡಬಹುದು?'
  )))
];

export const packVersion = 'Hospital discovery 1.0';

export const answerLabels = localized(
  ['Yes', 'No', 'Unsure', 'Skip'],
  ['હા', 'ના', 'ખબર નથી', 'છોડી દો'],
  ['हाँ', 'नहीं', 'पता नहीं', 'छोड़ दें'],
  ['हो', 'नाही', 'माहीत नाही', 'सोडा'],
  ['ಹೌದು', 'ಇಲ್ಲ', 'ಗೊತ್ತಿಲ್ಲ', 'ಬಿಡಿ']
);

export const voiceHelp = localized(
  'After speaking, say “save answer”. To hear it again, say “repeat question”. To stop, say “pause interview”.',
  'જવાબ પછી “જવાબ સેવ કરો” કહો. ફરી સાંભળવા “પ્રશ્ન ફરી કહો” કહો. અટકવા “ઇન્ટરવ્યૂ થોભાવો” કહો.',
  'जवाब के बाद “जवाब सेव करो” कहें। फिर सुनने के लिए “सवाल दोहराओ” कहें। रुकने के लिए “इंटरव्यू रोको” कहें।',
  'उत्तरानंतर “उत्तर सेव करा” म्हणा. पुन्हा ऐकायला “प्रश्न पुन्हा सांगा” म्हणा. थांबायला “इंटरव्ह्यू थांबवा” म्हणा.',
  'ಉತ್ತರದ ನಂತರ “ಉತ್ತರ ಸೇವ್ ಮಾಡಿ” ಎಂದು ಹೇಳಿ. ಮತ್ತೆ ಕೇಳಲು “ಪ್ರಶ್ನೆ ಮತ್ತೆ ಹೇಳಿ” ಎನ್ನಿ. ನಿಲ್ಲಿಸಲು “ಸಂದರ್ಶನ ನಿಲ್ಲಿಸಿ” ಎನ್ನಿ.'
);

export const pickerPrompt = localized(
  'Say yes, no, or unsure.',
  'હા, ના, કે ખબર નથી કહો.',
  'हाँ, नहीं, या पता नहीं कहें।',
  'हो, नाही, किंवा माहीत नाही म्हणा.',
  'ಹೌದು, ಇಲ್ಲ, ಅಥವಾ ಗೊತ್ತಿಲ್ಲ ಎಂದು ಹೇಳಿ.'
);

const commands = {
  yes: ['yes', 'ha', 'haan', 'ha ji', 'હા', 'हाँ', 'हां', 'हो', 'ಹೌದು'],
  no: ['no', 'na', 'nahi', 'ના', 'નહીં', 'નહિ', 'नहीं', 'नही', 'नाही', 'ಇಲ್ಲ'],
  unsure: ['unsure', 'not sure', 'i don’t know', "i don't know", 'ખબર નથી', 'પતા નથી', 'पता नहीं', 'मालूम नहीं', 'माहीत नाही', 'माहित नाही', 'ಗೊತ್ತಿಲ್ಲ'],
  save: ['save answer', 'જવાબ સેવ કરો', 'जवाब सेव करो', 'जवाब सेव करें', 'उत्तर सेव करा', 'ಉತ್ತರ ಸೇವ್ ಮಾಡಿ'],
  repeat: ['repeat question', 'પ્રશ્ન ફરી કહો', 'सवाल दोहराओ', 'सवाल दोहराएँ', 'प्रश्न पुन्हा सांगा', 'ಪ್ರಶ್ನೆ ಮತ್ತೆ ಹೇಳಿ'],
  pause: ['pause interview', 'ઇન્ટરવ્યૂ થોભાવો', 'इंटरव्यू रोको', 'इंटरव्यू रोकें', 'इंटरव्ह्यू थांबवा', 'ಸಂದರ್ಶನ ನಿಲ್ಲಿಸಿ'],
  skip: ['skip question', 'પ્રશ્ન છોડી દો', 'सवाल छोड़ दो', 'प्रश्न सोडा', 'ಪ್ರಶ್ನೆ ಬಿಡಿ']
};

export function speechCommand(text) {
  const normalized = text.toLowerCase().replace(/[\p{P}\p{S}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return Object.keys(commands).find(key => commands[key].some(alias =>
    alias.replace(/[\p{P}\p{S}]/gu, ' ') === normalized
  ));
}
