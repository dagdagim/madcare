import { localDate } from '../config/hospitalTime';
import { contains, repos } from '../config/repo';

/** "MC-2026-000246", "mc 2026 246", "MC-246" or only "246". Null when it is not a patient number, such as a phone or a name. */
export const readPatientNumber = (typed: unknown): { year?: string; digits: string } | null => {
  const text = typeof typed === 'string' ? typed.trim() : '';
  const short = text.match(/^(?:MC[\s-]*)?(\d{1,6})$/i);
  if (short) return { digits: short[1].padStart(6, '0') };
  // Without MC the year must look like one, because 0911 223344 is a phone.
  const full = text.match(/^MC[\s-]*(\d{4})[\s-]*(\d{1,6})$/i) || text.match(/^(20\d\d)[\s-]+(\d{1,6})$/);
  return full ? { year: full[1], digits: full[2].padStart(6, '0') } : null;
};

/**
 * The files with this number, this year's first. The count goes on from year to year, so the last digits nearly always
 * mean one file, whatever its year. A number that was joined to an older file opens that file.
 */
export const patientsByNumber = async (typed: unknown): Promise<any[]> => {
  const number = readPatientNumber(typed);
  if (!number) return [];
  const { year, digits } = number;
  const files = year ? await repos.patients.find({ patientId: `MC-${year}-${digits}` })
    : (await repos.patients.find({ patientId: contains(`-${digits}`) })).filter(p => p.patientId.endsWith(`-${digits}`));
  const thisYear = `MC-${localDate().slice(0, 4)}-`;
  files.sort((a, b) => Number(b.patientId.startsWith(thisYear)) - Number(a.patientId.startsWith(thisYear)) || b.patientId.localeCompare(a.patientId));
  const open = await Promise.all(files.map(p => (p.mergedInto ? repos.patients.findOne({ patientId: p.mergedInto }) : p)));
  return open.filter((p, i) => p && open.findIndex(x => x?.patientId === p.patientId) === i);
};
