// guide.mjs: "why it matters" for a finding. Fixed text chosen by the kind of finding, nothing generated.
// Wording checked against the Digital Personal Data Protection Act, 2023 and the Rules, 2025. Not legal advice.

export const guideHeader = 'Why it matters refers to the Digital Personal Data Protection Act, 2023 and the Rules, ' +
  '2025. These duties are due to apply from 13 May 2027, so treat them as readiness checks until then. The Schedule ' +
  'H1 rule already applies. This is not legal advice.';

const OUTSIDE = 'If whoever receives it processes it on the hospital’s behalf, a valid contract is required ' +
  '(section 8(2)), with security safeguards in it (Rule 6(1)(f)). If they use it for their own purpose the position ' +
  'differs, so check their role.';
const PHONES = 'Personal data needs reasonable security safeguards (section 8(5)), including control over access to ' +
  'computer resources where that applies (Rule 6(1)(b)). A copy on a phone is not by itself a breach.';
const ACCESS = 'The Act covers digital records, and paper that is later typed or scanned (section 3(a)). Where it ' +
  'applies, reasonable security safeguards are required (section 8(5)). Limiting access to paper is good practice ' +
  'either way.';
const LOGINS = 'The Rules ask for control over access (Rule 6(1)(b)) and logs that help detect unauthorised access ' +
  '(Rule 6(1)(c)). A shared login makes it hard to tell who did what.';
const HOLDER = 'The hospital stays responsible for processing done on its behalf (section 8(1)). Safeguards include ' +
  'being able to carry on if data is lost or locked, with backups as one example (Rule 6(1)(d)).';
const KEEPING = 'Personal data is to be erased when consent is withdrawn or its purpose is over, whichever is first, ' +
  'unless a law requires keeping it (section 8(7)). The Rules also set one year retention periods (Rule 6(1)(e) and ' +
  'Rule 8(3)). Ask the records lead before erasing anything.';
const IDS = 'ID numbers need reasonable security safeguards (section 8(5)). Where consent is the basis, only the data ' +
  'necessary for the purpose may be taken (section 6(1)).';
const BACKUP = 'The Rules ask for reasonable measures to keep working if data is destroyed or access to it is lost, ' +
  'for example backups (Rule 6(1)(d)).';

// Keyed by the ids of the findings and of the pairs of answers in check.mjs.
export const why = {
  agreement: OUTSIDE,
  'agreement-unknown': OUTSIDE,
  'agreement-yes': OUTSIDE,
  phone: PHONES,
  unlocked: ACCESS,
  'open-access': ACCESS,
  computer: LOGINS,
  holder: HOLDER,
  'never-destroyed': KEEPING,
  forever: KEEPING,
  'years-destroyed': KEEPING,
  'id-numbers': IDS,
  backup: BACKUP
};
