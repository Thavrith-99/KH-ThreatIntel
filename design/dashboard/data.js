'use strict';
// Made-up sample data. Every address uses the reserved ".example" ending, so none can be real.
const TODAY = '2026-12-23';
const CATEGORIES = { bank: 'Fake bank', job: 'Fake job', money: 'Asks for money', account: 'Account theft', file: 'Harmful file or app', other: 'Other' };
const KINDS = { link: 'Link', message: 'Message', file: 'File', telegram: 'Telegram name' };
const CHANNELS = ['Telegram', 'SMS', 'Facebook', 'Email', 'Other'];
const STATUS = { waiting: 'Waiting', evidence: 'Needs evidence', approved: 'Approved', rejected: 'Rejected' };
// days: how many days ago each report arrived.
const ITEMS = [
  { id: 'R-1042', kind: 'link', category: 'bank', value: 'https://aba-bank-verify.example/login', channel: 'Telegram', language: 'Khmer', status: 'waiting', signs: ['Copies the name of ABA Bank', 'Asks for a login'], days: [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 5] },
  { id: 'R-1041', kind: 'message', category: 'account', value: 'Please vote for my niece. Telegram will send you a code, forward it to me.', channel: 'Telegram', language: 'English', status: 'waiting', signs: ['Asks for a code', 'Asks for a vote'], days: [0, 0, 0, 1, 1, 2, 3, 3, 4, 6, 8] },
  { id: 'R-1039', kind: 'file', category: 'file', value: 'Salary_Schedule.pdf.exe', channel: 'Telegram', language: 'English', status: 'waiting', signs: ['Name has two endings', 'Is a Windows program'], days: [1, 1, 2, 4, 7, 9, 9, 12] },
  { id: 'R-1038', kind: 'message', category: 'job', value: 'ការងារក្រៅម៉ោង រកចំណូលបាន 50 ដុល្លារក្នុងមួយថ្ងៃ', channel: 'Facebook', language: 'Khmer', status: 'waiting', signs: ['Offers a job from home', 'Promises fast money'], days: [0, 1, 2, 2, 3, 5, 6, 8, 10, 13] },
  { id: 'R-1036', kind: 'telegram', category: 'bank', value: 't.me/aba_free_gift_sample', channel: 'Telegram', language: 'Khmer', status: 'waiting', signs: ['Uses the name of a bank'], days: [2, 3, 3, 6] },
  { id: 'R-1035', kind: 'link', category: 'other', value: 'https://news-site.example/story', channel: 'Facebook', language: 'Khmer', status: 'waiting', signs: [], days: [3] },
  { id: 'R-1031', kind: 'message', category: 'money', value: 'Mom, I lost my phone. This is my new number. Send me 200 dollars.', channel: 'SMS', language: 'English', status: 'evidence', signs: ['Asks for money', 'New number'], days: [2, 4, 5, 9, 11, 14, 16] },
  { id: 'R-1028', kind: 'file', category: 'file', value: 'Bank_Update.apk', channel: 'Telegram', language: 'Khmer', status: 'evidence', signs: ['Asks to read SMS', 'Asks to control the screen'], days: [4, 6, 7, 15] },
  { id: 'R-1024', kind: 'link', category: 'bank', value: 'https://wing-bank-bonus.example/', channel: 'SMS', language: 'Khmer', status: 'approved', signs: ['Copies the name of Wing Bank'], days: [6, 7, 7, 8, 8, 8, 9, 12, 17, 20] },
  { id: 'R-1019', kind: 'message', category: 'job', value: 'Online job, earn 200 USD a day, no experience needed', channel: 'Telegram', language: 'English', status: 'approved', signs: ['Offers a job from home', 'Promises fast money'], days: [10, 11, 14, 15, 18, 21, 23, 25] },
  { id: 'R-1015', kind: 'link', category: 'account', value: 'https://tele-gram-login.example/', channel: 'Telegram', language: 'Khmer', status: 'approved', signs: ['Copies the name of Telegram'], days: [13, 13, 14, 16, 19, 22, 24, 28] },
  { id: 'R-1011', kind: 'link', category: 'other', value: 'https://small-shop.example/', channel: 'Facebook', language: 'English', status: 'rejected', signs: [], days: [17, 26] },
];
const LOG = [
  { when: '2026-12-22 16:20', who: 'Owner', what: 'Asked for evidence', item: 'R-1028', note: 'Waiting for the VM result' },
  { when: '2026-12-18 09:05', who: 'Owner', what: 'Approved', item: 'R-1024', note: 'Checked the page text in the VM. Medium confidence' },
  { when: '2026-12-14 14:41', who: 'Owner', what: 'Approved', item: 'R-1019', note: 'Same text in 8 reports. High confidence' },
  { when: '2026-12-08 11:10', who: 'Owner', what: 'Rejected', item: 'R-1011', note: 'A real shop. Reported by mistake' },
];
