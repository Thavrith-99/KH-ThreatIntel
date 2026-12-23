import type { Finding, Reason } from './types';

// Every gap has a fixed limit, so long hostile text cannot make these slow.
const SIGNS: [Reason, RegExp, RegExp][] = [
  [
    'askMoney',
    /\b(?:send|transfer|lend|loan|wire|pay|need|borrow|deposit)\b(?!\s+you\b)[^!?\n]{0,40}(?:\$|៛|\b(?:usd|khr|dollars?|money|riels?|cash|deposit|fee)\b)/i,
    /(?:ផ្ញើ|វេរ|ផ្ទេរ|ខ្ចី|បង់|ត្រូវការ).{0,30}(?:លុយ|ប្រាក់(?!ខែ)|ដុល្លារ|រៀល|\$|៛)/,
  ],
  [
    'askCode',
    /\b(?:send|give|tell|share|forward|provide|reply with|what is|what's)\b[^.!?\n]{0,40}\b(?:otp|pin|cvv|passwords?|passcode|codes?)\b|\bcodes?\b[^!?\n]{0,30}\b(?:send|forward|give|tell) (?:it|me)\b/i,
    /(?:ផ្ញើ|ប្រាប់|ផ្តល់|ចែករំលែក).{0,30}(?:កូដ|ពាក្យសម្ងាត់|លេខសម្ងាត់|OTP|PIN)|កូដ.{0,30}(?:ផ្ញើ|ប្រាប់|ឱ្យ).{0,10}(?:មក|ខ្ញុំ)/i,
  ],
  [
    'newNumber',
    /\bnew (?:phone )?number\b|\bchanged my number\b|\b(?:lost|broke|dropped) my phone\b|\bphone (?:is|was|got) (?:lost|broken|stolen)\b/i,
    /លេខថ្មី|(?:ប្តូរ|ដូរ)លេខ|(?:បាត់|ខូច)ទូរស័ព្ទ|ទូរស័ព្ទ.{0,10}(?:បាត់|ខូច)/,
  ],
  [
    'accountThreat',
    /\baccount\b[^.!?\n]{0,20}\b(?:locked|blocked|suspended|closed)\b/i,
    /គណនី.{0,25}(?:បិទ|ផ្អាក|ចាក់សោ)/,
  ],
  [
    'urgent',
    /\b(?:urgent(?:ly)?|immediately|right now|asap|act now|within \d{1,3} (?:minutes?|hours?))\b/i,
    /បន្ទាន់|ភ្លាមៗ|ប្រញាប់/,
  ],
  [
    'prize',
    /\b(?:you(?:'ve| have)? won|winner|lottery|prize|lucky draw)\b/i,
    /ឈ្នះ|រង្វាន់|(?:^|[^ះ])ឆ្នោត/,
  ],
  [
    'job',
    /\b(?:part[- ]time|online|remote|easy) (?:job|work)\b|\bwork(?:ing)? (?:from|at) home\b|\bjob offer\b|\b(?:we are|we're|now) hiring\b/i,
    /ការងារ.{0,5}(?:ក្រៅម៉ោង|អនឡាញ|ងាយ)|ធ្វើការ(?:ពី|នៅ)ផ្ទះ|ជ្រើសរើសបុគ្គលិក/,
  ],
  [
    'invest',
    /\b(?:invest(?:ment|ing|or)?s?|trading|forex|crypto(?:currency)?|bitcoin)\b/i,
    /វិនិយោគ|ដាក់ទុន|គ្រីបតូ/,
  ],
  [
    'easyMoney',
    /\b(?:earn|make|income|profits?|commission|returns?)\b[^!?\n]{0,20}\d[^!?\n]{0,15}(?:\/|\b(?:per|an?|each|every) )(?:day|hour|week)\b|\bdaily (?:profits?|income|returns?)\b|\bguaranteed? [^.!?\n]{0,20}(?:profits?|returns?|income)\b|\b(?:profits?|returns?|income) (?:is |are )?guaranteed\b|\bdouble your money\b|\b(?:no risk|risk[- ]free|easy money)\b/i,
    /(?:ចំណូល|រកបាន|ចំណេញ|កម្រៃ).{0,30}(?:មួយថ្ងៃ|ប្រចាំថ្ងៃ|រាល់ថ្ងៃ|មួយសប្តាហ៍)|ធានា.{0,20}(?:ចំណេញ|ចំណូល)|(?:ចំណូល|ចំណេញ)ខ្ពស់|គ្មានហានិភ័យ/,
  ],
  ['vote', /\bvote for\b/i, /បោះឆ្នោត/],
];
// "Do not share this code" is good advice, not a request.
const ADVICE = /\b(?:do not|don't|dont|never|not)\s+(?:send|give|tell|share|forward|provide)\b[^.,;!?\n]*/gi;
const ADVICE_KM = /(?:កុំ|មិនត្រូវ) ?[^\s។,!?]*/g;

/** Finds common signs of a scam in the words of a message, in Khmer and English. */
export function findSigns(message: string): Finding[] {
  const text = message.replace(/[\u200b-\u200d]/g, '').replace(/’/g, "'").replace(ADVICE, ' ').replace(ADVICE_KM, ' ');
  const found = SIGNS.filter(([, en, km]) => en.test(text) || km.test(text)).map(([reason]) => reason);
  // A "vote" that needs a login code is a common way to steal Telegram accounts.
  if (found.includes('vote') && !found.includes('askCode') && /\b(?:otp|codes?)\b|កូដ/i.test(text)) found.push('askCode');
  return found.map((reason) => ({ reason }));
}
