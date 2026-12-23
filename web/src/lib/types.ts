export interface Indicator {
  type: 'domain' | 'url' | 'sha256' | 'ip';
  value: string;
  report_id: string;
  status: 'active' | 'inactive' | 'disputed';
  origin: 'sample' | 'public-research' | 'our-finding';
  defanged?: string;
}

export type Reason =
  | 'known'
  | 'listedBefore'
  | 'underReview'
  | 'hiddenAddress'
  | 'ipAddress'
  | 'specialLetters'
  | 'hiddenCharacters'
  | 'lookAlike'
  | 'shortLink'
  | 'notWebLink'
  | 'riskyLinkFile'
  | 'doubleExtension'
  | 'riskyType'
  | 'archive'
  | 'reallyProgram'
  | 'tooLarge'
  | 'appFile'
  | 'appMix'
  | 'appScreen'
  | 'appSms'
  | 'appNotifications'
  | 'appOverlay'
  | 'appAdmin'
  | 'appInstall'
  | 'appHidden'
  | 'unreadable'
  | 'programInside'
  | 'payment'
  | 'askMoney'
  | 'askCode'
  | 'newNumber'
  | 'urgent'
  | 'prize'
  | 'accountThreat'
  | 'job'
  | 'invest'
  | 'easyMoney'
  | 'vote'
  | 'webFile'
  | 'anyoneCanPost'
  | 'official'
  | 'telegramName'
  | 'emptyFile'
  | 'notFound';

export interface Finding {
  reason: Reason;
  detail?: string;
}

export interface Result {
  level: 'red' | 'high' | 'yellow' | 'careful' | 'grey' | 'official';
  findings: Finding[];
  /** Whose official address it is. */
  brand?: string;
  match?: Indicator;
}

export interface Report {
  id: string;
  title: string;
  title_km: string;
  date: string;
  summary: string;
  summary_km: string;
  origin: Indicator['origin'];
}
