import { Visit } from '../types';

/** The route every outpatient follows. Each stage lists the visit statuses that belong to it. */
export const STAGES = [
  { id: 'register', label: 'Reception', statuses: ['WAITING_REGISTRATION_PAYMENT', 'REGISTERED'] },
  { id: 'triage', label: 'Triage', statuses: ['WAITING_TRIAGE'] },
  { id: 'doctor', label: 'Doctor', statuses: ['TRIAGE_COMPLETED', 'WAITING_DOCTOR', 'IN_CONSULTATION'] },
  { id: 'tests', label: 'Tests', statuses: ['LAB_REQUESTED', 'RADIOLOGY_REQUESTED', 'LAB_IN_PROGRESS'] },
  { id: 'results', label: 'Results review', statuses: ['LAB_COMPLETED', 'RADIOLOGY_COMPLETED', 'DOCTOR_REVIEW'] },
  { id: 'pharmacy', label: 'Pharmacy', statuses: ['PHARMACY'] },
  { id: 'done', label: 'Finished', statuses: ['DISCHARGED'] }
];

/** Finished, or the patient never came. */
export const isClosed = (status: string) => ['DISCHARGED', 'NO_SHOW'].includes(status);
export const stageIndex = (status: string) => STAGES.findIndex(s => s.statuses.includes(status));

export const TRIAGE_LEVELS = [
  { name: 'Emergency', color: 'bg-rose-600', target: 'See now' },
  { name: 'Very urgent', color: 'bg-orange-500', target: 'Within 10 minutes' },
  { name: 'Urgent', color: 'bg-yellow-400', target: 'Within 1 hour' },
  { name: 'Routine', color: 'bg-green-600', target: 'Within 4 hours' }
];

const rank = (v: Visit) => {
  if (v.visitType === 'Emergency' && !v.triageLevel) return 0;
  const i = TRIAGE_LEVELS.findIndex(l => l.name === v.triageLevel);
  return i === -1 ? TRIAGE_LEVELS.length : i;
};

/** Sickest first, then whoever has waited longest. Someone who did not come when called waits behind the others of the same urgency. */
export const byPriority = (a: Visit, b: Visit) =>
  rank(a) - rank(b) || Number(!!a.skippedAt) - Number(!!b.skippedAt) || new Date(a.registrationDate).getTime() - new Date(b.registrationDate).getTime();

export const waitedFor = (since: string | Date): string => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(since).getTime()) / 60000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  const days = Math.floor(minutes / 1440);
  return `${days} day${days > 1 ? 's' : ''}`;
};

/** Leaves out entries such as "None", so they are never shown as an allergy. Keep in step with prescriptionSafety.ts. */
export const known = (list?: string[]) => (list || []).filter(x => x && !/^(none|none known|nil|no|n\/a|nkda|unknown|no allergies|no known allergies)\.?$/i.test(x.trim()));

/** Never guess a blood group: without a test it is Unknown. */
export const bloodGroupOf = (group?: string) => (group && !/pending|unknown/i.test(group) ? group : 'Unknown');
