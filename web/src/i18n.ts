import type { IconName } from './lib/icons';
import type { Reason, Result } from './lib/types';

export type Lang = 'km' | 'en';

export const langPaths = () => [
  { params: { lang: undefined }, props: { lang: 'km' as Lang } },
  { params: { lang: 'en' }, props: { lang: 'en' as Lang } },
];

interface Level {
  icon: IconName;
  title: string;
  steps: string[];
}

interface CheckStrings {
  levels: Record<Result['level'], Level>;
  reasons: Record<Reason, string>;
  item: string;
  details: string;
  appId: string;
  permissions: string;
  noPermissions: string;
  appSteps: string[];
  why: string;
  next: string;
  sample: string;
  research: string;
  readReport: string;
  messageSteps: string[];
  official: (brand: string) => string;
  found: (links: number, shown: number) => string;
  copy: string;
  copied: string;
  again: string;
  noQr: string;
  qrText: string;
  qrFrom: string;
  emptyInput: string;
  notPicture: string;
  badInput: string;
  working: string;
  fileError: string;
}

// All Khmer text needs native review.
const appStepsEn = [
  'Do not install it.',
  'Get the app from Google Play, or from the link on the company\'s official website.',
  'If you already installed it, turn on airplane mode, remove the app and call your bank.',
];
const appStepsKm = [
  'កុំដំឡើងវា។',
  'ទាញយកកម្មវិធីពី Google Play ឬពីតំណនៅលើគេហទំព័រផ្លូវការរបស់ក្រុមហ៊ុន។',
  'បើអ្នកបានដំឡើងវារួចហើយ សូមបើករបៀបយន្តហោះ លុបកម្មវិធី ហើយទូរស័ព្ទទៅធនាគាររបស់អ្នក។',
];
export const checkStrings: Record<Lang, CheckStrings> = {
  en: {
    levels: {
      red: {
        icon: 'danger',
        title: 'Known threat',
        steps: [
          'Do not open it. Do not type any password or code.',
          'Delete the message, and warn the person who sent it by phone.',
          'If you already opened it, disconnect from the internet and call your bank. At work, tell your IT team too.',
        ],
      },
      high: { icon: 'danger', title: 'High risk', steps: appStepsEn },
      yellow: {
        icon: 'warning',
        title: 'Warning signs',
        steps: [
          'Do not open it yet.',
          'Call the sender on a number you already know, and ask if they sent it.',
          'Not sure? Show it to someone you trust, your bank, or the IT team at work.',
        ],
      },
      careful: {
        icon: 'phone',
        title: 'Be careful',
        steps: [
          'This can be a normal message. Check who sent it before you do what it asks.',
          'If it is about money or your account, call the person on a number you already know.',
          'Never share a password or login code.',
        ],
      },
      grey: {
        icon: 'unknown',
        title: 'Not found - this does not mean it is safe',
        steps: [
          'If you did not expect it, call the sender before you open it.',
          'Never share a password or login code.',
          'New threats may not be in our list yet.',
        ],
      },
      official: {
        icon: 'globe',
        title: 'Matches an official address',
        steps: [
          'Never share a password, PIN or login code with anyone.',
          'The message with this link can still be a scam.',
          'To be sure, type the address yourself.',
        ],
      },
    },
    reasons: {
      known: 'It matches an entry in our published threat list.',
      listedBefore: 'It was in our threat list before. The entry is no longer active.',
      underReview: 'It is in our list, but someone asked for a correction and we are reviewing it.',
      hiddenAddress: 'The link hides its real address. It really goes to:',
      ipAddress: 'The link uses numbers instead of a website name.',
      specialLetters: 'The website name uses special letters that can imitate normal ones:',
      hiddenCharacters: 'It contains hidden characters that can disguise a name.',
      lookAlike: 'The name looks like a well-known website, but it is not the one we have on record:',
      shortLink: 'This link sends you to another address. You cannot see which one.',
      notWebLink: 'This is not a normal website link:',
      riskyLinkFile: 'The link points to a file type that can carry harmful programs:',
      doubleExtension: 'The name has two endings. It pretends to be a document, but it is a program.',
      riskyType: 'This file type can run programs on your device:',
      archive: 'This is a packed file. Look at what is inside before you open anything:',
      reallyProgram: 'This file is really a Windows program, but its name does not say so.',
      tooLarge: 'The file is over 100 MB, so we could not compare it with our threat list.',
      appFile: 'This is an Android app. A file like this skips the checks of the official app store.',
      appMix: 'It asks for several powers that apps use to steal from bank accounts. Some real apps use them too.',
      appScreen: 'It can ask to read your screen and press buttons for you.',
      appSms: 'It can ask to read your SMS, including bank codes.',
      appNotifications: 'It can ask to read your notifications, including login codes.',
      appOverlay: 'It can ask to show windows over other apps, such as a fake login page.',
      appAdmin: 'It can ask for device control, which makes it hard to remove.',
      appInstall: 'It can ask to install other apps.',
      appHidden: 'Another app is hidden inside it:',
      unreadable: 'We could not look inside this file. It may be damaged, or built to block checks.',
      payment: 'This is a payment code. The name inside can be false. Before you pay, check the name that your bank app shows. The code says:',
      programInside: 'This packed file has a program inside:',
      askMoney: 'It asks for money.',
      askCode: 'It asks for a password or code. Banks and Telegram never need you to send one.',
      newNumber: 'It talks about a lost phone or a new number. Thieves often say this when they pretend to be someone you know.',
      urgent: 'It asks you to hurry. Scams do this so that you do not stop to check.',
      prize: 'It talks about a prize.',
      accountThreat: 'It says your account will be closed or blocked.',
      job: 'It offers a job online or from home.',
      invest: 'It talks about investing or trading.',
      easyMoney: 'It promises fast or certain money. Real jobs and investments cannot promise this.',
      vote: 'It asks you to vote for someone. Thieves use false votes to steal Telegram accounts.',
      webFile: 'This file opens as a web page. Thieves send files like this to show a false login page:',
      anyoneCanPost: 'Anyone can publish on this website, so a page or account there can still be a scam.',
      official: 'This is the address we have on record:',
      telegramName: 'This Telegram name uses the name of a bank, but anyone can choose such a name. Look for the real account on the official website:',
      emptyFile: 'This file is empty, so there is nothing inside to check. The download may not have finished.',
      notFound: 'It is not in our list, and we saw no common warning signs.',
    },
    item: 'What you checked',
    details: 'Technical details',
    appId: 'App ID',
    permissions: 'Permissions it asks for',
    noPermissions: 'None',
    appSteps: appStepsEn,
    why: 'Why',
    next: 'What to do next',
    sample: 'SAMPLE DATA for testing. This is not a real threat.',
    research: 'From public research, not our own finding.',
    readReport: 'Read the report',
    messageSteps: [
      'Do not send money or any code.',
      'Call the person on the number you used before, not a number from the message.',
      'If you already sent money or a code, call your bank now.',
    ],
    official: (brand) => `Matches ${brand}'s official address`,
    found: (links, shown) =>
      `${links === 1 ? '1 link' : `${links} links`} found in the message.${shown < links ? ` Only the ${shown} most serious results are shown.` : ' The most serious result is open. Tap the others to read them.'}`,
    copy: 'Copy result',
    copied: 'Copied',
    again: 'New check',
    noQr: 'We found no QR code in this picture. Try a clearer or closer picture.',
    qrText: 'This QR code holds text, not a link:',
    qrFrom: 'QR code',
    emptyInput: 'Paste a link or message first.',
    notPicture: 'This is not a picture that your browser can open. Choose a photo or screenshot, such as a JPG or PNG.',
    badInput: 'We found no link and no common scam signs here. It can still be a scam. If it asks for money or a code, call the person first.',
    working: 'Checking on your device...',
    fileError: 'We could not read this file. It was not checked.',
  },
  km: {
    levels: {
      red: {
        icon: 'danger',
        title: 'ការគំរាមកំហែងដែលគេស្គាល់',
        steps: [
          'កុំបើកវា។ កុំវាយបញ្ចូលពាក្យសម្ងាត់ ឬលេខកូដ (OTP) ណាមួយ។',
          'លុបសារនោះ ហើយទូរស័ព្ទប្រាប់អ្នកដែលបានផ្ញើវា។',
          'បើអ្នកបានបើកវារួចហើយ សូមផ្តាច់អ៊ីនធឺណិត ហើយទូរស័ព្ទទៅធនាគាររបស់អ្នក។ នៅកន្លែងធ្វើការ សូមប្រាប់ក្រុម IT ផងដែរ។',
        ],
      },
      high: { icon: 'danger', title: 'ហានិភ័យខ្ពស់', steps: appStepsKm },
      yellow: {
        icon: 'warning',
        title: 'មានសញ្ញាព្រមាន',
        steps: [
          'កុំទាន់បើកវា។',
          'ទូរស័ព្ទទៅអ្នកផ្ញើតាមលេខដែលអ្នកស្គាល់ ហើយសួរថាតើពួកគេបានផ្ញើវាមែនឬទេ។',
          'មិនប្រាកដ? សូមបង្ហាញវាទៅមនុស្សដែលអ្នកទុកចិត្ត ធនាគាររបស់អ្នក ឬក្រុម IT នៅកន្លែងធ្វើការ។',
        ],
      },
      careful: {
        icon: 'phone',
        title: 'សូមប្រុងប្រយ័ត្ន',
        steps: [
          'នេះអាចជាសារធម្មតា។ សូមពិនិត្យថាអ្នកណាផ្ញើវា មុនពេលធ្វើតាម។',
          'បើវានិយាយអំពីប្រាក់ ឬគណនីរបស់អ្នក សូមទូរស័ព្ទទៅបុគ្គលនោះតាមលេខដែលអ្នកស្គាល់។',
          'កុំចែករំលែកពាក្យសម្ងាត់ ឬលេខកូដ (OTP)។',
        ],
      },
      grey: {
        icon: 'unknown',
        title: 'មិនមានក្នុងបញ្ជីរបស់យើង - នេះមិនមានន័យថាវាមានសុវត្ថិភាពទេ',
        steps: [
          'បើអ្នកមិនបានរង់ចាំវា សូមទូរស័ព្ទទៅអ្នកផ្ញើមុនពេលបើក។',
          'កុំចែករំលែកពាក្យសម្ងាត់ ឬលេខកូដ (OTP)។',
          'ការគំរាមកំហែងថ្មីៗ ប្រហែលជាមិនទាន់មានក្នុងបញ្ជីរបស់យើងទេ។',
        ],
      },
      official: {
        icon: 'globe',
        title: 'ត្រូវនឹងអាសយដ្ឋានផ្លូវការ',
        steps: [
          'កុំចែករំលែកពាក្យសម្ងាត់ លេខ PIN ឬលេខកូដ (OTP) ជាមួយនរណាម្នាក់។',
          'សារដែលមានតំណនេះនៅតែអាចជាការបោកប្រាស់។',
          'ដើម្បីឱ្យប្រាកដ សូមវាយអាសយដ្ឋានដោយខ្លួនឯង។',
        ],
      },
    },
    reasons: {
      known: 'វាត្រូវនឹងទិន្នន័យក្នុងបញ្ជីគំរាមកំហែងដែលយើងបានផ្សាយ។',
      listedBefore: 'វាធ្លាប់មានក្នុងបញ្ជីរបស់យើង ប៉ុន្តែឥឡូវមិនសកម្មទៀតទេ។',
      underReview: 'វាមានក្នុងបញ្ជីរបស់យើង ប៉ុន្តែមានគេស្នើសុំកែតម្រូវ ហើយយើងកំពុងពិនិត្យ។',
      hiddenAddress: 'តំណនេះលាក់អាសយដ្ឋានពិត។ វានាំទៅកាន់៖',
      ipAddress: 'តំណនេះប្រើលេខជំនួសឈ្មោះគេហទំព័រ។',
      specialLetters: 'ឈ្មោះគេហទំព័រប្រើអក្សរពិសេសដែលអាចក្លែងជាអក្សរធម្មតា៖',
      hiddenCharacters: 'វាមានតួអក្សរលាក់ដែលអាចបន្លំឈ្មោះ។',
      lookAlike: 'ឈ្មោះនេះស្រដៀងនឹងគេហទំព័រល្បី ប៉ុន្តែមិនមែនជាគេហទំព័រដែលយើងមានក្នុងបញ្ជីទេ៖',
      shortLink: 'តំណនេះនាំអ្នកទៅអាសយដ្ឋានផ្សេង។ អ្នកមិនអាចមើលឃើញថាទៅណាទេ។',
      notWebLink: 'នេះមិនមែនជាតំណគេហទំព័រធម្មតាទេ៖',
      riskyLinkFile: 'តំណនេះនាំទៅប្រភេទឯកសារដែលអាចផ្ទុកកម្មវិធីគ្រោះថ្នាក់៖',
      doubleExtension: 'ឈ្មោះមានកន្ទុយពីរ។ វាធ្វើពុតជាឯកសារ ប៉ុន្តែវាជាកម្មវិធី។',
      riskyType: 'ប្រភេទឯកសារនេះអាចដំណើរការកម្មវិធីលើឧបករណ៍របស់អ្នក៖',
      archive: 'នេះជាឯកសារបង្រួម។ សូមមើលអ្វីនៅខាងក្នុងមុនពេលបើក៖',
      reallyProgram: 'ឯកសារនេះពិតជាកម្មវិធី Windows ប៉ុន្តែឈ្មោះរបស់វាមិនបង្ហាញដូច្នេះទេ។',
      tooLarge: 'ឯកសារធំជាង 100 MB ដូច្នេះយើងមិនអាចប្រៀបធៀបវាជាមួយបញ្ជីគំរាមកំហែងរបស់យើងទេ។',
      appFile: 'នេះជាកម្មវិធី Android។ ឯកសារបែបនេះរំលងការត្រួតពិនិត្យរបស់ហាងកម្មវិធីផ្លូវការ។',
      appMix: 'វាសុំសិទ្ធិច្រើនយ៉ាងដែលកម្មវិធីចោរប្រើដើម្បីលួចប្រាក់ពីគណនីធនាគារ។ កម្មវិធីពិតខ្លះក៏ប្រើវាដែរ។',
      appScreen: 'វាអាចសុំមើលអេក្រង់របស់អ្នក និងចុចប៊ូតុងជំនួសអ្នក។',
      appSms: 'វាអាចសុំអានសារ SMS របស់អ្នក រួមទាំងលេខកូដធនាគារ (OTP)។',
      appNotifications: 'វាអាចសុំអានការជូនដំណឹងរបស់អ្នក រួមទាំងលេខកូដ (OTP)។',
      appOverlay: 'វាអាចសុំបង្ហាញផ្ទាំងពីលើកម្មវិធីផ្សេង ដូចជាទំព័រចូលគណនីក្លែងក្លាយ។',
      appAdmin: 'វាអាចសុំគ្រប់គ្រងឧបករណ៍ ដែលធ្វើឱ្យពិបាកលុបវា។',
      appInstall: 'វាអាចសុំដំឡើងកម្មវិធីផ្សេងទៀត។',
      appHidden: 'មានកម្មវិធីមួយទៀតលាក់នៅខាងក្នុង៖',
      unreadable: 'យើងមិនអាចមើលខាងក្នុងឯកសារនេះបានទេ។ វាអាចខូច ឬត្រូវបានបង្កើតឡើងដើម្បីរារាំងការពិនិត្យ។',
      payment: 'នេះជាកូដទូទាត់ប្រាក់។ ឈ្មោះនៅខាងក្នុងអាចក្លែងក្លាយ។ មុនពេលបង់ប្រាក់ សូមពិនិត្យឈ្មោះដែលកម្មវិធីធនាគាររបស់អ្នកបង្ហាញ។ កូដនេះសរសេរថា៖',
      programInside: 'ឯកសារបង្រួមនេះមានកម្មវិធីនៅខាងក្នុង៖',
      askMoney: 'វាសុំប្រាក់។',
      askCode: 'វាសុំពាក្យសម្ងាត់ ឬលេខកូដ (OTP)។ ធនាគារ និង Telegram មិនដែលត្រូវការឱ្យអ្នកផ្ញើវាទេ។',
      newNumber: 'វានិយាយអំពីការបាត់ទូរស័ព្ទ ឬលេខថ្មី។ ចោរនិយាយបែបនេះពេលក្លែងជាមនុស្សដែលអ្នកស្គាល់។',
      urgent: 'វាសុំឱ្យអ្នកប្រញាប់។ ចោរធ្វើបែបនេះ ដើម្បីកុំឱ្យអ្នកឈប់ពិនិត្យ។',
      prize: 'វានិយាយអំពីរង្វាន់។',
      accountThreat: 'វាប្រាប់ថាគណនីរបស់អ្នកនឹងត្រូវបិទ ឬផ្អាក។',
      job: 'វាផ្តល់ការងារតាមអនឡាញ ឬធ្វើពីផ្ទះ។',
      invest: 'វានិយាយអំពីការវិនិយោគ ឬការជួញដូរ។',
      easyMoney: 'វាសន្យាប្រាក់លឿន ឬប្រាក់ចំណេញប្រាកដ។ ការងារ និងការវិនិយោគពិតមិនអាចសន្យាបែបនេះទេ។',
      vote: 'វាសុំឱ្យអ្នកបោះឆ្នោតឱ្យនរណាម្នាក់។ ចោរប្រើការបោះឆ្នោតក្លែងក្លាយដើម្បីលួចគណនី Telegram។',
      webFile: 'ឯកសារនេះបើកជាទំព័រគេហទំព័រ។ ចោរផ្ញើឯកសារបែបនេះដើម្បីបង្ហាញទំព័រចូលគណនីក្លែងក្លាយ៖',
      anyoneCanPost: 'នរណាក៏អាចផ្សាយនៅលើគេហទំព័រនេះបានដែរ ដូច្នេះទំព័រ ឬគណនីនៅទីនោះនៅតែអាចជាការបោកប្រាស់។',
      official: 'នេះជាអាសយដ្ឋានដែលយើងមានក្នុងបញ្ជី៖',
      telegramName: 'ឈ្មោះ Telegram នេះប្រើឈ្មោះធនាគារ ប៉ុន្តែនរណាក៏អាចជ្រើសឈ្មោះបែបនេះបានដែរ។ សូមរកគណនីពិតនៅលើគេហទំព័រផ្លូវការ៖',
      emptyFile: 'ឯកសារនេះទទេ ដូច្នេះគ្មានអ្វីនៅខាងក្នុងសម្រាប់ពិនិត្យទេ។ ការទាញយកប្រហែលជាមិនទាន់ចប់។',
      notFound: 'វាមិនមានក្នុងបញ្ជីរបស់យើង ហើយយើងមិនឃើញសញ្ញាព្រមានទូទៅទេ។',
    },
    item: 'អ្វីដែលអ្នកបានពិនិត្យ',
    details: 'ព័ត៌មានបច្ចេកទេស',
    appId: 'អត្តសញ្ញាណកម្មវិធី (App ID)',
    permissions: 'សិទ្ធិដែលវាសុំ',
    noPermissions: 'គ្មាន',
    appSteps: appStepsKm,
    why: 'មូលហេតុ',
    next: 'អ្វីដែលត្រូវធ្វើបន្ទាប់',
    sample: 'ទិន្នន័យគំរូសម្រាប់សាកល្បង។ នេះមិនមែនជាការគំរាមកំហែងពិតទេ។',
    research: 'មកពីការស្រាវជ្រាវសាធារណៈ មិនមែនជាការរកឃើញរបស់យើងទេ។',
    readReport: 'អានរបាយការណ៍',
    messageSteps: [
      'កុំផ្ញើប្រាក់ ឬលេខកូដ (OTP) ណាមួយ។',
      'ទូរស័ព្ទទៅបុគ្គលនោះតាមលេខដែលអ្នកធ្លាប់ប្រើ មិនមែនលេខក្នុងសារទេ។',
      'បើអ្នកបានផ្ញើប្រាក់ ឬលេខកូដរួចហើយ សូមទូរស័ព្ទទៅធនាគាររបស់អ្នកឥឡូវនេះ។',
    ],
    official: (brand) => `ត្រូវនឹងអាសយដ្ឋានផ្លូវការរបស់ ${brand}`,
    found: (links, shown) =>
      `រកឃើញតំណ ${links} ក្នុងសារ។${shown < links ? ` បង្ហាញតែលទ្ធផលធ្ងន់ធ្ងរបំផុត ${shown}។` : ' លទ្ធផលធ្ងន់ធ្ងរបំផុតបើករួចហើយ។ ចុចលើលទ្ធផលផ្សេងទៀតដើម្បីអាន។'}`,
    copy: 'ចម្លងលទ្ធផល',
    copied: 'បានចម្លង',
    again: 'ពិនិត្យថ្មី',
    noQr: 'យើងរកមិនឃើញកូដ QR ក្នុងរូបភាពនេះទេ។ សូមសាកល្បងរូបភាពច្បាស់ជាងនេះ។',
    qrText: 'កូដ QR នេះមានអត្ថបទ មិនមែនតំណទេ៖',
    qrFrom: 'កូដ QR',
    emptyInput: 'សូមបិទភ្ជាប់តំណ ឬសារជាមុនសិន។',
    notPicture: 'ឯកសារនេះមិនមែនជារូបភាពដែលអាចបើកបានទេ។ សូមជ្រើសរើសរូបថត ឬរូបថតអេក្រង់ ដូចជា JPG ឬ PNG។',
    badInput: 'យើងរកមិនឃើញតំណ ឬសញ្ញាបោកប្រាស់ទូទៅនៅទីនេះទេ។ វានៅតែអាចជាការបោកប្រាស់។ បើវាសុំប្រាក់ ឬលេខកូដ សូមទូរស័ព្ទទៅបុគ្គលនោះជាមុនសិន។',
    working: 'កំពុងពិនិត្យលើឧបករណ៍របស់អ្នក...',
    fileError: 'យើងមិនអាចអានឯកសារនេះបានទេ។ វាមិនត្រូវបានពិនិត្យទេ។',
  },
};
