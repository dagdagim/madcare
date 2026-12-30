import { PrescriptionItem } from '../types';

export const FREQUENCIES = [
  { code: 'OD', label: 'Once a day', perDay: 1, am: 'በቀን 1 ጊዜ' },
  { code: 'BID', label: 'Twice a day', perDay: 2, am: 'በቀን 2 ጊዜ' },
  { code: 'TID', label: '3 times a day', perDay: 3, am: 'በቀን 3 ጊዜ' },
  { code: 'QID', label: '4 times a day', perDay: 4, am: 'በቀን 4 ጊዜ' },
  { code: 'Q4H', label: 'Every 4 hours', perDay: 6, am: 'በየ4 ሰዓቱ' },
  { code: 'Q6H', label: 'Every 6 hours', perDay: 4, am: 'በየ6 ሰዓቱ' },
  { code: 'Q8H', label: 'Every 8 hours', perDay: 3, am: 'በየ8 ሰዓቱ' },
  { code: 'Q12H', label: 'Every 12 hours', perDay: 2, am: 'በየ12 ሰዓቱ' },
  { code: 'NOCTE', label: 'At bedtime', perDay: 1, am: 'ማታ ከመኝታ በፊት' },
  { code: 'STAT', label: 'One dose now', perDay: 1, am: 'አሁን 1 ጊዜ ብቻ' }
];

export const DOSE_UNITS = ['tablet', 'capsule', 'ml', 'mg', 'g', 'puff', 'drop', 'sachet', 'application', 'ampoule', 'vial', 'unit'];
const UNITS_AM: Record<string, string> = {
  tablet: 'ኪኒን', capsule: 'ካፕሱል', ml: 'ሚ.ሊ', mg: 'ሚ.ግ', g: 'ግራም', puff: 'ፓፍ', drop: 'ጠብታ', sachet: 'ከረጢት',
  application: 'ቅባት', ampoule: 'አምፑል', vial: 'ቫያል', unit: 'ዩኒት'
};

type Route = { name: string; verb: string; how: string; amHow: string; amVerb: string };
export const ROUTES: Route[] = [
  { name: 'Oral', verb: 'Take', how: 'by mouth', amHow: 'በአፍ', amVerb: 'ይውሰዱ' },
  { name: 'Inhaled', verb: 'Inhale', how: '', amHow: 'በመተንፈስ', amVerb: 'ይውሰዱ' },
  { name: 'Topical', verb: 'Apply', how: 'to the skin', amHow: 'በቆዳ ላይ', amVerb: 'ይቀቡ' },
  { name: 'Eye', verb: 'Put', how: 'in the eye', amHow: 'በዓይን ውስጥ', amVerb: 'ይጨምሩ' },
  { name: 'Ear', verb: 'Put', how: 'in the ear', amHow: 'በጆሮ ውስጥ', amVerb: 'ይጨምሩ' },
  { name: 'Sublingual', verb: 'Dissolve', how: 'under the tongue', amHow: 'ከምላስ ስር', amVerb: 'ያሟሙ' },
  { name: 'Rectal', verb: 'Insert', how: 'in the rectum', amHow: 'በፊንጢጣ', amVerb: 'ያስገቡ' },
  { name: 'Vaginal', verb: 'Insert', how: 'in the vagina', amHow: 'በብልት ውስጥ', amVerb: 'ያስገቡ' },
  { name: 'IV', verb: 'Give', how: 'into a vein (by a health worker)', amHow: 'በደም ስር በጤና ባለሙያ', amVerb: 'ይሰጣል' },
  { name: 'IM', verb: 'Give', how: 'into a muscle (by a health worker)', amHow: 'በጡንቻ በጤና ባለሙያ', amVerb: 'ይሰጣል' },
  { name: 'Subcutaneous', verb: 'Inject', how: 'under the skin', amHow: 'ከቆዳ ስር', amVerb: 'ይወጉ' }
];

export const ADVICE = [
  { en: 'After food', am: 'ከምግብ በኋላ' },
  { en: '30 minutes before food', am: 'ከምግብ 30 ደቂቃ በፊት' },
  { en: 'With plenty of water', am: 'ከብዙ ውሃ ጋር' },
  { en: 'Finish the full course', am: 'መድኃኒቱን እስከ መጨረሻው ይጨርሱ' },
  { en: 'Do not drink alcohol', am: 'አልኮል አይጠጡ' },
  { en: 'May cause drowsiness', am: 'እንቅልፍ ሊያመጣ ይችላል' },
  { en: 'Shake before use', am: 'ከመጠቀምዎ በፊት በደንብ ይነቅንቁ' }
];

const plural = (n: number, unit: string) => (n > 1 && !['ml', 'mg', 'g'].includes(unit) ? `${unit}s` : unit);
const frequencyOf = (item: Partial<PrescriptionItem>) => FREQUENCIES.find(f => f.code === item.frequencyCode);
const routeOf = (item: Partial<PrescriptionItem>) => ROUTES.find(r => r.name === item.route);

export const doseText = (item: Partial<PrescriptionItem>) =>
  item.doseAmount && item.doseUnit ? `${item.doseAmount} ${plural(item.doseAmount, item.doseUnit)}` : item.dose || '';

/** "Take 1 tablet by mouth 3 times a day for 5 days." Older records without structured fields fall back to their text. */
export const directions = (item: Partial<PrescriptionItem>): string => {
  const route = routeOf(item);
  const f = frequencyOf(item);
  const days = item.durationDays ? ` for ${item.durationDays} day${item.durationDays > 1 ? 's' : ''}` : '';
  const often = f?.code === 'STAT' ? 'as one dose now' : `${(f?.label || item.frequency || '').toLowerCase()}${days}`;
  return `${[route?.verb || 'Take', doseText(item), route?.how, often, item.prn ? 'only when needed' : ''].filter(Boolean).join(' ')}.`;
};

/** The same directions in Amharic for the patient, or '' when the record has no structured fields. */
export const directionsAm = (item: Partial<PrescriptionItem>): string => {
  const route = routeOf(item);
  const f = frequencyOf(item);
  if (!route || !f || !item.doseAmount || !item.doseUnit) return '';
  const days = item.durationDays && f.code !== 'STAT' ? `ለ${item.durationDays} ${item.durationDays > 1 ? 'ቀናት' : 'ቀን'}` : '';
  const parts = [`${item.doseAmount} ${UNITS_AM[item.doseUnit] || item.doseUnit} ${route.amHow}`, f.am, days, item.prn ? 'ሲያስፈልግ ብቻ' : ''].filter(Boolean);
  const advice = ADVICE.filter(a => (item.instructions || '').includes(a.en)).map(a => a.am);
  return `${parts.join('፣ ')} ${route.amVerb}።${advice.length ? ` ${advice.join('። ')}።` : ''}`;
};

/** What the doctor still has to fill in, in the words of the form. */
export const missingFrom = (item: Partial<PrescriptionItem>): string[] =>
  [(!item.doseAmount || !item.doseUnit) && 'dose', !item.route && 'route', !frequencyOf(item) && 'how often', !item.durationDays && 'days'].filter((x): x is string => !!x);

/** Tablets, capsules and similar are counted. Bottles, tubes and inhalers are counted as one pack. 0 while the dose is not complete. */
export const quantityFor = (item: Partial<PrescriptionItem>): number => {
  const f = frequencyOf(item);
  if (!item.doseAmount || !f || !item.durationDays) return 0;
  if (!['tablet', 'capsule', 'sachet', 'ampoule', 'vial'].includes(item.doseUnit || '')) return 1;
  return Math.ceil(item.doseAmount * (f.code === 'STAT' ? 1 : f.perDay * item.durationDays));
};
