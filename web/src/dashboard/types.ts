/** What the reviewer API sends. Keep this the same as server/khti_server/. */
export type Kind = 'link' | 'message' | 'file' | 'telegram';
export type Category = 'bank' | 'job' | 'money' | 'account' | 'file' | 'other';
export type Status = 'waiting' | 'evidence' | 'approved' | 'rejected';
export type SourceApp = 'telegram' | 'sms' | 'facebook' | 'email' | 'other';
export type Confidence = 'low' | 'medium' | 'high';
export type Role = 'reviewer' | 'owner';

export interface Item {
  id: number;
  kind: Kind;
  /** In a safe form: links cannot be tapped. */
  value: string;
  language: 'km' | 'en';
  status: Status;
  reports: number;
  category: Category;
  source_app: SourceApp;
  first_day: string;
  last_day: string;
  waiting_days: number;
}
export interface ItemPage {
  total: number;
  today: string;
  items: Item[];
}
export interface Decision {
  id: number;
  item_id: number;
  reviewer: string;
  action: Status;
  reason: string;
  confidence: Confidence | null;
  decided_at: string;
}
export type ItemDetail = Item & { history: Decision[] };
export interface Day {
  day: string;
  reports: number;
}
export interface Overview {
  per_day: Day[];
  reports: number;
  reports_before: number;
  by_category: { category: Category; reports: number }[];
  by_status: Partial<Record<Status, number>>;
  rising: { id: number; kind: Kind; value: string; status: Status; now: number; was: number }[];
  longest_wait: number;
}
export interface Me {
  id: number;
  name: string;
  role: Role;
  needs_login: boolean;
}
export interface TeamMember {
  id: number;
  name: string;
  role: Role;
  active: boolean;
  passkeys: number;
}
export interface AccountEvent {
  id: number;
  at: string;
  name: string;
  by: string | null;
  event: 'login' | 'logout' | 'passkey_added' | 'code_made' | 'added' | 'reset' | 'turned_off' | 'turned_on';
}
export interface SetupCode {
  setup_code: string;
}
