export type Mark = "keep" | "review" | "remove";
export type EvidenceKind = "connected" | "message" | "invite" | "endorsement";
export interface Person {
  key: string;
  name: string;
  company: string;
  title: string;
  connectedOn: string | null;
  source?: DatedRow;
}
export interface Evidence {
  key: string;
  kind: EvidenceKind;
  date: string;
  src: string;
  row: number;
}
export interface ReportRow {
  dataset: string;
  rows: number;
  kept: number;
  skipped: number;
  status: "ok" | "missing" | "empty" | "unreadable" | "unsupported";
  src?: string;
  duplicates?: number;
  note?: string;
  ignoredFiles?: string[];
}
export interface SourceRow {
  src: string;
  row: number;
}
export interface DatedRow extends SourceRow {
  date: string | null;
  rawDate: string;
}
export interface ArchiveMessage extends DatedRow {
  conversationId: string;
  conversationTitle: string;
  sender: string;
  recipients: string;
  subject: string;
  content: string;
}
export interface ArchiveInvitation extends DatedRow {
  from: string;
  to: string;
  message: string;
  direction: string;
}
export interface Recommendation extends DatedRow {
  direction: "received" | "given";
  name: string;
  company: string;
  title: string;
  text: string;
  status: string;
  linkedProfile?: string;
}
export interface ArchiveJob extends DatedRow {
  company: string;
  title: string;
  url: string;
}
export interface JobSeekerPreferences extends SourceRow {
  titles: string[];
  locations: string[];
  employmentTypes: string[];
  industries: string[];
  companySizes: string[];
  openToRecruiters: boolean | null;
}
export interface JobPosting extends SourceRow {
  title: string;
  company: string;
  state: string;
  employmentType: string;
  location: string;
  industry: string;
  seniority: string;
  createdOn: string | null;
  listedOn: string | null;
  closedOn: string | null;
  expiresOn: string | null;
}
export interface SavedJobAlert extends SourceRow {
  keywords: string;
  locationIds: string[];
  workplaceTypes: string[];
  employmentTypes: string[];
  experienceLevels: string[];
  frequency: string;
  channels: string[];
  smartExpansion: boolean | null;
}
export interface JobFolder {
  preferences: JobSeekerPreferences[];
  postings: JobPosting[];
  savedAnswers: { questions: number; answered: number } | null;
  alerts?: SavedJobAlert[];
}
export interface CompanyFollow extends DatedRow {
  company: string;
}
export interface ArchiveMedia extends DatedRow {
  type: string;
  description: string;
  url: string;
  timestamp?: number;
}
export interface ArchiveEvent extends DatedRow {
  title: string;
  status: string;
  url: string;
  timestamp?: number;
}
export interface ArchiveReceipt extends DatedRow {
  description: string;
  currency: string;
  subtotal: string | null;
  tax: string | null;
  total: string | null;
}
export interface AdTargetingRecord extends SourceRow {
  categories: { name: string; columns: number[]; values: string[] }[];
}
export interface RegistrationRecord extends DatedRow {
  subscriptionTypes: string;
}
export interface EmailAddressRecord extends DatedRow {
  maskedAddress: string;
  primary: boolean | null;
  confirmed: boolean | null;
}
export interface MaskedPhoneNumber extends SourceRow {
  maskedNumber: string;
  hasExtension: boolean;
}
export interface PhoneNumberRecord extends MaskedPhoneNumber {
  type: string;
}
export interface WhatsAppPhoneNumberRecord extends MaskedPhoneNumber {
  isWhatsAppNumber: boolean | null;
}
export interface PrivateIdentityAsset extends SourceRow {
  format: string | null;
  extractedWordCount: number | null;
}
export interface ConnectionNote extends SourceRow {
  name: string;
  text: string;
  profileKey: string;
  createdAt: string;
  editedAt: string;
}
interface CareerEntry extends SourceRow {
  title: string;
  description: string;
  startedOn: string;
  finishedOn: string;
}
export interface CareerPosition extends CareerEntry {
  company: string;
  location: string;
}
export interface CareerProject extends CareerEntry {
  url: string;
}
export interface CareerEducation extends CareerEntry {
  school: string;
  activities: string;
}
export interface CareerVolunteerRole extends CareerEntry {
  organization: string;
  cause: string;
}
export interface SupportedCause extends SourceRow {
  name: string;
}
export interface ProfileDetails extends SourceRow {
  name: string;
  headline: string;
  summary: string;
  industry: string;
  location: string;
  websites: string[];
}
export interface ProfileSummary extends SourceRow {
  text: string;
}
export interface ProfileSkill extends SourceRow {
  name: string;
}
export interface LearningItem extends SourceRow {
  title: string;
  type: string;
  lastWatched: string | null;
  completed: string | null;
  saved: boolean;
}
export interface Certification extends SourceRow {
  name: string;
  authority: string;
  startedOn: string | null;
  finishedOn: string | null;
}
export interface SkillsAndLearning {
  skills: ProfileSkill[];
  receivedBySkill: { name: string; count: number }[];
  learning: LearningItem[];
  certifications: Certification[];
}
export interface ArchiveRecords {
  messages: ArchiveMessage[];
  guideMessages?: ArchiveMessage[];
  learningCoachMessages?: ArchiveMessage[];
  learningRolePlayMessages?: ArchiveMessage[];
  invitations: ArchiveInvitation[];
  applications: ArchiveJob[];
  savedJobs: ArchiveJob[];
  companyFollows: CompanyFollow[];
  richMedia?: ArchiveMedia[];
  events?: ArchiveEvent[];
  receipts?: ArchiveReceipt[];
  adTargeting?: AdTargetingRecord[];
  registration?: RegistrationRecord[];
  emailAddresses?: EmailAddressRecord[];
  phoneNumbers?: PhoneNumberRecord[];
  whatsAppPhoneNumbers?: WhatsAppPhoneNumberRecord[];
  privateIdentityAssets?: PrivateIdentityAsset[];
  notes?: ConnectionNote[];
}
export interface Snapshot {
  importedAt: string;
  people: Person[];
  evidence: Evidence[];
  report: ReportRow[];
  // Older snapshots leave out datasets the importer did not yet support.
  archive?: ArchiveRecords;
  jobs?: JobFolder;
  recommendations?: Recommendation[];
  positions?: CareerPosition[];
  projects?: CareerProject[];
  education?: CareerEducation[];
  volunteering?: CareerVolunteerRole[];
  causes?: SupportedCause[];
  profile?: ProfileDetails[];
  profileSummaries?: ProfileSummary[];
  dateOnlyConnectionsByMonth?: Record<string, number>;
  skillsAndLearning?: SkillsAndLearning;
}
