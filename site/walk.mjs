// The initial question sheet, "Walk through": the person describes the work in their own words.
// The wording is unchanged, so the recorded question clips still apply.

const localized = (en, gu, hi, mr, kn) => ({ en, gu, hi, mr, kn });
const question = (id, department, record, field, type, prompts, followups = {}) => ({
  id, key: id, line: id, department, record, field, type, prompts,
  followups: Object.fromEntries(Object.entries(followups).map(([branch, list]) =>
    [branch, list.map(item => ({ type: 'text', ...item, key: item.id, line: item.id, department, record }))]))
});
const afterYes = (id, field, prompts) => ({ yes: [{ id, field, prompts }] });

export const walkPack = [
  question('H1', 'pharmacy', 'Schedule H1 register', 'Retention period', 'text', localized(
    'How many years do you keep the H1 register?',
    'H1 register કેટલાં વરસ રાખો છો?',
    'H1 register कितने साल रखते हैं?',
    'H1 register किती वर्षं ठेवता?',
    'H1 register ಎಷ್ಟು ವರ್ಷ ಇಡುತ್ತೀರಿ?'
  ), { answered: [
    { id: 'H1a', field: 'Retention start', type: 'text', prompts: localized(
      'When does that period start for the H1 register?',
      'H1 register રાખવાનાં વર્ષો ક્યારથી ગણો છો?',
      'H1 register रखने के ये साल कब से गिनते हैं?',
      'H1 register ठेवायची ही वर्षं कधीपासून मोजता?',
      'H1 register ಇಡಬೇಕಾದ ವರ್ಷಗಳ ಲೆಕ್ಕ ಯಾವ ದಿನದಿಂದ ಶುರುವಾಗುತ್ತೆ?'
    ) }
  ] }),
  question('H2', 'pharmacy', 'Schedule H1 register', 'Storage and access', 'text', localized(
    'Where is the H1 register kept, and who can open it?',
    'H1 register ક્યાં રાખો છો અને એ ખોલવાની પરવાનગી કોને છે?',
    'H1 register कहाँ रखते हैं और इसे कौन खोल सकता है?',
    'H1 register कुठे ठेवता आणि ते उघडायची परवानगी कोणाला आहे?',
    'H1 register ಎಲ್ಲಿಡ್ತೀರಿ, ಅದನ್ನು ತೆರೆಯಲು ಯಾರಿಗೆ ಅನುಮತಿ ಇದೆ ಅಂತ ಹೇಳ್ತೀರಾ?'
  )),
  question('H3', 'pharmacy', 'Prescriptions', 'Copies and locations', 'text', localized(
    'After dispensing, where do the paper and digital copies of the prescription go?',
    'દવા આપ્યા પછી prescriptionની કાગળની કોપી ક્યાં જાય છે? અને digital copy ક્યાં જાય છે?',
    'दवा देने के बाद prescription की काग़ज़ वाली कॉपी कहाँ जाती है? और digital copy कहाँ जाती है?',
    'औषध दिल्यावर prescription ची कागदी प्रत कुठे जाते? आणि digital copy कुठे जाते?',
    'ಔಷಧ ಕೊಟ್ಟ ಮೇಲೆ prescriptionನ ಪೇಪರ್ ಕಾಪಿ ಮತ್ತು digital copy ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತವೆ?'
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
    'ಇದಕ್ಕೆ ಯಾರ ಫೋನ್ ಅಥವಾ ಯಾವ group ಬಳಸುತ್ತೀರಿ, ಆ copy ಯಾರಿಗೆ ನೋಡಲು ಸಿಗುತ್ತೆ ಅಂತ ಹೇಳ್ತೀರಾ?'
  ))),
  question('H5', 'lab', 'Lab reports', 'Storage and access', 'text', localized(
    'Where are lab reports saved, and who can open them?',
    'lab report ક્યાં save કરો છો અને એ કોણ ખોલી શકે છે?',
    'lab report कहाँ save करते हैं और उसे कौन खोल सकता है?',
    'lab report कुठे save करता आणि तो कोणाला उघडता येतो?',
    'lab report ಎಲ್ಲಿ save ಮಾಡ್ತೀರಿ, ಅದನ್ನು ಯಾರು ತೆರೆಯಬಹುದು ಅಂತ ಹೇಳ್ತೀರಾ?'
  )),
  question('H6', 'lab', 'Lab reports', 'Report delivery and copies', 'text', localized(
    'How do patients get their report, and where does a copy stay?',
    'દર્દીને report કેવી રીતે મળે છે અને એની copy ક્યાં રહે છે?',
    'मरीज़ को report कैसे मिलती है, और उसकी copy कहाँ रहती है?',
    'रुग्णाला report कसा मिळतो आणि त्याची copy कुठे राहते?',
    'ರೋಗಿಗೆ report ಹೇಗೆ ಸಿಗುತ್ತೆ, ಅದರ copy ಎಲ್ಲಿ ಉಳಿಯುತ್ತೆ ಅಂತ ಹೇಳ್ತೀರಾ?'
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
    'ಯಾವ labಗೆ ಕಳಿಸ್ತೀರಿ, test ಜೊತೆಗೆ ರೋಗಿಯ ಯಾವ ವಿವರಗಳನ್ನು ಕಳಿಸ್ತೀರಿ ಅಂತ ಹೇಳ್ತೀರಾ?'
  ))),
  question('H8', 'records', 'Patient case files and discharge summaries', 'Copies, storage and access', 'text', localized(
    'After discharge, where are the patient file and discharge summary kept, and who can see them?',
    'Discharge પછી patient file અને discharge summary ક્યાં રાખો છો અને કોણ જોઈ શકે?',
    'Discharge के बाद patient file और discharge summary कहाँ रहती हैं और कौन देख सकता है?',
    'Discharge नंतर patient file आणि discharge summary कुठे ठेवता आणि कोण पाहू शकतं?',
    'Discharge ಆದ ಮೇಲೆ patient file ಮತ್ತು discharge summary ಎಲ್ಲಿರುತ್ತವೆ, ಅವನ್ನು ಯಾರು ನೋಡಬಹುದು ಅಂತ ಹೇಳ್ತೀರಾ?'
  )),
  question('H9', 'records', 'Patient case files and discharge summaries', 'Retention and disposal', 'text', localized(
    'How long do you keep patient files, from when, and what happens after that?',
    'Patient file કેટલો સમય રાખો છો, ક્યારથી ગણો છો અને પછી તેનું શું કરો છો?',
    'Patient file कितने समय तक रखते हैं, कब से गिनते हैं और उसके बाद क्या करते हैं?',
    'Patient file किती काळ ठेवता, कधीपासून मोजता आणि मग तिचं काय करता?',
    'Patient file ಎಷ್ಟು ಸಮಯ ಇಡ್ತೀರಿ, ಆ ಲೆಕ್ಕ ಯಾವಾಗ ಶುರುವಾಗುತ್ತೆ, ಆಮೇಲೆ ಫೈಲನ್ನು ಏನು ಮಾಡ್ತೀರಿ ಅಂತ ಹೇಳ್ತೀರಾ?'
  )),
  question('H10', 'records', 'Patient case files and discharge summaries', 'Off-site storage or vendor', 'yes-no', localized(
    'Do any patient files or backups stay outside the hospital or with a vendor?',
    'Patient file કે backup હોસ્પિટલની બહાર કે કોઈ vendor પાસે રહે છે?',
    'क्या कोई patient file या backup अस्पताल के बाहर या किसी vendor के पास रहता है?',
    'पेशंटच्या काही फाईल्स किंवा त्यांचे backup हॉस्पिटलबाहेर किंवा एखाद्या vendor कडे ठेवता का?',
    'ಯಾವುದಾದರೂ patient file ಅಥವಾ backup ಆಸ್ಪತ್ರೆಯ ಹೊರಗೆ ಅಥವಾ vendor ಬಳಿ ಇರುತ್ತದೆಯೇ?'
  ), afterYes('H10a', 'Vendor, location and retrieval', localized(
    'Where are they kept, who keeps them, and who can get them back?',
    'એ ક્યાં અને કોની પાસે રહે છે, અને પાછાં કોણ મંગાવી શકે?',
    'ये कहाँ और किसके पास रहते हैं, और इन्हें वापस कौन मँगा सकता है?',
    'ते कुठे आणि कोणाकडे असतात, आणि परत कोण मागवू शकतं?',
    'ಅವುಗಳನ್ನು ಎಲ್ಲಿ ಇಡ್ತಾರೆ, ಯಾರ ಹತ್ತಿರ ಇರುತ್ತವೆ, ಯಾರು ವಾಪಸ್ ತರಿಸಿಕೊಳ್ಳಬಹುದು ಅಂತ ಹೇಳ್ತೀರಾ?'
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
    'पेशंटची कागदपत्रं TPA किंवा इन्शुरन्स कंपनीला पाठवता का?',
    'ರೋಗಿಯ documents ಅನ್ನು TPA ಅಥವಾ insurance ಕಂಪನಿಗೆ ಕಳುಹಿಸುತ್ತೀರಾ?'
  ), afterYes('H12a', 'Claim recipient, documents and channel', localized(
    'Which documents go to whom, and how do you send them?',
    'કયા documents કોને અને કેવી રીતે મોકલો છો?',
    'कौन-से documents किसे और कैसे भेजते हैं?',
    'कोणती कागदपत्रं कोणाला पाठवता? ती कशी पाठवता?',
    'ಯಾವ documents ಯಾರಿಗೆ ಹೇಗೆ ಕಳಿಸ್ತೀರಿ?'
  ))),
  question('H13', 'billing', 'Insurance / TPA claim records', 'Copies, access and retention', 'text', localized(
    'Where do claim copies stay, who can see them, and for how long?',
    'Claimની copy ક્યાં રહે છે, કોણ જોઈ શકે અને કેટલો સમય રાખો છો?',
    'Claim की copy कहाँ रहती है, कौन देख सकता है, और कितने समय तक रखते हैं?',
    'Claim ची copy कुठे ठेवता, कोण पाहू शकतं आणि किती काळ ठेवता?',
    'Claim copy ಎಲ್ಲಿಡ್ತೀರಿ, ಅದನ್ನು ಯಾರು ನೋಡಬಹುದು, ಎಷ್ಟು ಸಮಯ ಇಡ್ತೀರಿ ಅಂತ ಹೇಳ್ತೀರಾ?'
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
    'શિફ્ટ બદલાય ત્યારે દર્દીની નોંધો આવતી શિફ્ટના સ્ટાફને કેવી રીતે આપો છો?',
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
    'ABHA नंबर को किससे link करते हैं? फिर उस record को कौन देख सकता है?',
    'तो कशाशी link करता आणि जोडलेला record कोण पाहू शकतं?',
    'ABHA ನಂಬರನ್ನು ಯಾವುದಕ್ಕೆ link ಮಾಡ್ತೀರಿ, ಹಾಗೆ link ಮಾಡಿದ record ಅನ್ನು ಯಾರು ನೋಡಬಹುದು ಅಂತ ಹೇಳ್ತೀರಾ?'
  )))
];
