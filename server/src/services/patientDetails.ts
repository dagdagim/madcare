import { HttpError } from '../config/httpError';
import { repos } from '../config/repo';
import { AuthRequest } from '../middleware/auth';
import { recordAudit } from '../controllers/apiControllers';

/**
 * Details that stay the same between visits. They are kept on the patient, so a returning patient is not asked again.
 * Temperature, blood pressure, weight and pulse belong to one visit and are saved with its vital signs.
 */
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const SEXES = ['Female', 'Male', 'Other'];
const LISTS = { allergies: 'Allergies', chronicConditions: 'Long-term conditions', longTermMedicines: 'Long-term medicines' } as const;
const NOTHING = /^(none|none known|nil|no|n\/a|nkda|unknown|no allergies|no known allergies)\.?$/i;

const cleanList = (value: unknown): string[] => {
  const words = (Array.isArray(value) ? value : [value]).filter((x): x is string => typeof x === 'string').map(x => x.trim().slice(0, 120)).filter(x => x && !NOTHING.test(x));
  return words.filter((x, i) => words.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 40);
};

/** Saves only what was sent and what is different, and writes the old and new value in the audit log. */
export const saveDetails = async (req: AuthRequest, patientId: string, sent: any) => {
  const patient = await repos.patients.findOne({ patientId });
  if (!patient) throw new HttpError(404, 'Patient not found');
  const changes: any = {};
  const said: string[] = [];

  if (req.user!.role === 'receptionist' && Object.keys(sent || {}).some(k => k !== 'gender')) throw new HttpError(403, 'Reception can correct the sex. The nurse or doctor changes medical details.');
  if (sent?.gender !== undefined && sent.gender !== patient.gender) {
    if (!SEXES.includes(sent.gender)) throw new HttpError(400, 'Choose the patient’s sex.');
    changes.gender = sent.gender;
    said.push(`Sex: ${patient.gender} → ${sent.gender}`);
  }

  for (const [key, label] of Object.entries(LISTS)) {
    if (sent?.[key] === undefined) continue;
    const next = cleanList(sent[key]), before: string[] = patient[key] || [];
    if (next.join('|') === cleanList(before).join('|')) continue;
    changes[key] = next;
    said.push(`${label}: ${before.join(', ') || 'none'} → ${next.join(', ') || 'none'}`);
  }
  if (sent?.heightCm !== undefined && sent.heightCm !== null && sent.heightCm !== '') {
    const heightCm = Math.round(Number(sent.heightCm) * 10) / 10;
    if (!(heightCm >= 30 && heightCm <= 250)) throw new HttpError(400, 'Enter a height between 30 and 250 cm.');
    if (heightCm !== patient.heightCm) {
      changes.heightCm = heightCm;
      said.push(`Height: ${patient.heightCm ?? 'none'} → ${heightCm} cm`);
    }
  }
  // An empty group means "not asked", so it never removes one that is known.
  if (sent?.bloodGroup && sent.bloodGroup !== patient.bloodGroup && !/pending|unknown/i.test(sent.bloodGroup)) {
    if (!BLOOD_GROUPS.includes(sent.bloodGroup)) throw new HttpError(400, 'Choose a blood group from the list.');
    if (patient.bloodGroupConfirmedAt && !['doctor', 'lab_tech'].includes(req.user!.role)) {
      throw new HttpError(409, `The lab confirmed blood group ${patient.bloodGroup}. Only a doctor or the lab can change it.`);
    }
    Object.assign(changes, { bloodGroup: sent.bloodGroup, bloodGroupConfirmedAt: null, bloodGroupConfirmedBy: null });
    said.push(`Blood group: ${patient.bloodGroup} → ${sent.bloodGroup}`);
  }
  if (!said.length) return patient;
  const updated = await repos.patients.updateOne({ patientId }, changes);
  await recordAudit(req, 'UPDATE_PATIENT_DETAILS', said.join('. '), patientId);
  return updated;
};

/**
 * Puts a tested blood group on the patient. A second test with another answer never replaces the first one:
 * one of the two samples may belong to someone else, so a doctor has to look. Returns the warning for the doctor.
 */
export const confirmBloodGroup = async (req: AuthRequest, patient: any, group: string): Promise<string> => {
  if (patient.bloodGroupConfirmedAt) return patient.bloodGroup === group ? '' : `Blood group ${group} does not match ${patient.bloodGroup} from an earlier test`;
  await repos.patients.updateOne({ patientId: patient.patientId }, { bloodGroup: group, bloodGroupConfirmedAt: new Date(), bloodGroupConfirmedBy: req.user!.name });
  await recordAudit(req, 'CONFIRM_BLOOD_GROUP', `Blood group ${group} confirmed by a lab test. Before: ${patient.bloodGroup}`, patient.patientId);
  return '';
};
