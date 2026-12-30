/**
 * What each lab test measures, its usual adult range, and the values that need a doctor at once.
 *
 * Ranges differ between laboratories and with altitude, so the hospital laboratory must review this file.
 * Critical limits sit within published hospital lists (Labcorp, University of Rochester, University of Iowa, Houston Methodist, Alberta Health Services).
 * The typhoid limits, 1:80 for O and 1:160 for H, are those used in Ethiopian studies (for example BMC Research Notes 2014, 7:653).
 * Every test that doctors can order has its own form here. A test that is not listed is typed in as free text.
 * Answers from a list have no unit. `range` is then the expected answer, and it is empty when no answer is abnormal.
 */
export interface Analyte {
  name: string;
  unit: string;
  range: string;
  rangeMale?: string;
  criticalBelow?: number;
  criticalAbove?: number;
  /** The only answers this part can have. Without it the part is a number, or words when `words` is set. */
  choices?: string[];
  /** Which answers are normal, when that is not simply the one written in `range`. */
  normal?: string[];
  /** The word shown for an answer that is not normal. */
  abnormal?: string;
  words?: boolean;
  suggestions?: string[];
  /** Asked only after this answer to an earlier part. */
  when?: { name: string; is: string };
  required?: boolean;
}

const pick = (name: string, choices: string[], range = '', extra: Partial<Analyte> = {}): Analyte => ({ name, unit: '', range, choices, ...extra });
const words = (name: string, extra: Partial<Analyte> = {}): Analyte => ({ name, unit: '', range: '', words: true, ...extra });
const NEGATIVE = [pick('Result', ['Negative', 'Positive'], 'Negative')];
const REACTIVE = pick('Result', ['Non-reactive', 'Reactive'], 'Non-reactive');
const PLUSES = ['Negative', 'Trace', '1+', '2+', '3+', '4+'];
const AMOUNT = ['None', 'Few', 'Moderate', 'Many'];
const TITRES = ['Non-reactive', '1:20', '1:40', '1:80', '1:160', '1:320', '1:640'];
const positive = { when: { name: 'Result', is: 'Positive' }, required: true };
const grown = (is: string): Analyte[] => [
  words('Organism', { when: { name: 'Result', is }, required: true }),
  words('Sensitive to', { when: { name: 'Result', is } }), words('Resistant to', { when: { name: 'Result', is } })
];

const GLUCOSE = { unit: 'mg/dL', criticalBelow: 50, criticalAbove: 450 };

export const LAB_REFERENCE: Array<{ match: RegExp; analytes: Analyte[] }> = [
  { match: /malaria.*(antigen|rdt)|(rapid|rdt).*malaria/i, analytes: [...NEGATIVE,
    pick('Species', ['P. falciparum', 'P. vivax', 'P. falciparum and another species', 'Another species, not P. falciparum'], '', positive)
  ] },
  { match: /malaria/i, analytes: [...NEGATIVE,
    pick('Species', ['P. falciparum', 'P. vivax', 'P. falciparum and P. vivax', 'P. malariae', 'P. ovale', 'Not identified'], '', positive),
    { name: 'Parasite density', unit: 'per µL', range: '', when: positive.when }
  ] },
  { match: /blood group/i, analytes: [pick('Result', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])] },
  { match: /widal/i, analytes: [
    pick('S. typhi O', TITRES, 'Below 1:80', { normal: TITRES.slice(0, 3), abnormal: 'High' }), pick('S. typhi H', TITRES, 'Below 1:160', { normal: TITRES.slice(0, 4), abnormal: 'High' })
  ] },
  { match: /peripheral blood film|\bpbf\b/i, analytes: [pick('Result', ['Normal', 'Abnormal'], 'Normal'), words('What was seen', { when: { name: 'Result', is: 'Abnormal' }, required: true })] },
  { match: /urinalysis/i, analytes: [
    pick('Colour', ['Pale yellow', 'Yellow', 'Dark yellow', 'Orange', 'Red', 'Brown'], 'Yellow', { normal: ['Pale yellow', 'Yellow', 'Dark yellow'] }),
    pick('Appearance', ['Clear', 'Slightly cloudy', 'Cloudy'], 'Clear'),
    { name: 'pH', unit: '', range: '4.5 - 8' }, { name: 'Specific gravity', unit: '', range: '1.005 - 1.03' },
    ...['Protein', 'Glucose', 'Ketones', 'Blood', 'Leucocytes'].map(name => pick(name, PLUSES, 'Negative')),
    pick('Nitrite', ['Negative', 'Positive'], 'Negative'), pick('Bilirubin', ['Negative', '1+', '2+', '3+'], 'Negative'), pick('Urobilinogen', ['Normal', 'Raised'], 'Normal'),
    pick('White cells per field', ['0 - 5', '6 - 10', '11 - 20', '21 - 50', 'Over 50'], '0 - 5', { abnormal: 'High' }), pick('Red cells per field', ['0 - 2', '3 - 10', '11 - 20', '21 - 50', 'Over 50'], '0 - 2', { abnormal: 'High' }),
    pick('Epithelial cells', AMOUNT), pick('Bacteria', AMOUNT, 'None'), words('Casts, crystals or other')
  ] },
  { match: /urine culture/i, analytes: [
    pick('Result', ['No growth', 'No significant growth', 'Mixed growth, repeat the sample', 'Growth'], 'No growth', { normal: ['No growth', 'No significant growth'] }),
    pick('Colony count, CFU/mL', ['Under 10,000', '10,000 to 100,000', 'Over 100,000'], '', { when: { name: 'Result', is: 'Growth' } }), ...grown('Growth')
  ] },
  { match: /culture/i, analytes: [pick('Result', ['No growth', 'Normal flora only', 'Growth'], 'Normal flora only', { normal: ['No growth', 'Normal flora only'] }), ...grown('Growth')] },
  // A pregnancy is not an abnormal result, so no answer is marked.
  { match: /pregnancy|\bhcg\b/i, analytes: [pick('Result', ['Negative', 'Positive'])] },
  { match: /stool examination/i, analytes: [
    pick('Consistency', ['Formed', 'Soft', 'Loose', 'Watery'], 'Formed or soft', { normal: ['Formed', 'Soft'] }), pick('Blood or mucus', ['None', 'Mucus', 'Blood', 'Blood and mucus'], 'None'), pick('Pus cells', AMOUNT, 'None'),
    pick('Ova and parasites', ['None seen', 'Seen'], 'None seen', { abnormal: 'Positive', required: true }),
    words('Which ones', { when: { name: 'Ova and parasites', is: 'Seen' }, required: true, suggestions: ['Entamoeba histolytica trophozoites', 'Entamoeba histolytica/dispar cysts', 'Giardia lamblia', 'Ascaris lumbricoides', 'Hookworm', 'Trichuris trichiura', 'Schistosoma mansoni', 'Hymenolepis nana', 'Taenia species', 'Strongyloides stercoralis', 'Enterobius vermicularis'] })
  ] },
  { match: /pylori|occult blood|\bfobt\b|strep a\b/i, analytes: NEGATIVE },
  { match: /hepatitis|hbsag|\bhcv\b|\bhiv\b/i, analytes: [REACTIVE] },
  { match: /syphilis|vdrl|\brpr\b/i, analytes: [REACTIVE, pick('Titre', ['1:1', '1:2', '1:4', '1:8', '1:16', '1:32', '1:64', 'Over 1:64'], '', { when: { name: 'Result', is: 'Reactive' } })] },
  { match: /\bafb\b/i, analytes: [pick('Result', ['No AFB seen', 'Scanty', '1+', '2+', '3+'], 'No AFB seen', { abnormal: 'Positive' })] },
  { match: /gram stain/i, analytes: [
    pick('Organisms', ['None seen', 'Seen'], 'None seen', { abnormal: 'Positive', required: true }),
    words('Which ones', { when: { name: 'Organisms', is: 'Seen' }, required: true, suggestions: ['Gram-positive cocci in clusters', 'Gram-positive cocci in chains', 'Gram-positive cocci in pairs', 'Gram-positive rods', 'Gram-negative rods', 'Gram-negative cocci in pairs', 'Yeast cells'] }),
    pick('White cells', AMOUNT, 'None')
  ] },
  { match: /complete blood count|\bcbc\b/i, analytes: [
    { name: 'White cells', unit: '×10³/µL', range: '4 - 10', criticalBelow: 1, criticalAbove: 50 },
    { name: 'Haemoglobin', unit: 'g/dL', range: '12 - 16', rangeMale: '13 - 17', criticalBelow: 7, criticalAbove: 22 },
    { name: 'Haematocrit', unit: '%', range: '36 - 46', rangeMale: '40 - 52' },
    { name: 'Platelets', unit: '×10³/µL', range: '150 - 450', criticalBelow: 20, criticalAbove: 1000 },
    { name: 'Neutrophils', unit: '%', range: '40 - 75' },
    { name: 'Lymphocytes', unit: '%', range: '20 - 45' }
  ] },
  { match: /\besr\b/i, analytes: [{ name: 'ESR', unit: 'mm/h', range: '0 - 20' }] },
  { match: /\binr\b|prothrombin/i, analytes: [{ name: 'Prothrombin time', unit: 'seconds', range: '11 - 13.5' }, { name: 'INR', unit: '', range: '0.8 - 1.2', criticalAbove: 5 }] },
  { match: /fasting blood (glucose|sugar)|\bfbg\b/i, analytes: [{ name: 'Glucose, fasting', range: '70 - 99', ...GLUCOSE }] },
  { match: /random blood (glucose|sugar)|\brbs\b/i, analytes: [{ name: 'Glucose, random', range: '70 - 140', ...GLUCOSE }] },
  { match: /hba1c/i, analytes: [{ name: 'HbA1c', unit: '%', range: '4 - 5.6' }] },
  { match: /lipid/i, analytes: [
    { name: 'Total cholesterol', unit: 'mg/dL', range: '< 200' }, { name: 'LDL', unit: 'mg/dL', range: '< 130' },
    { name: 'HDL', unit: 'mg/dL', range: '> 40' }, { name: 'Triglycerides', unit: 'mg/dL', range: '< 150' }
  ] },
  { match: /liver function|\blft\b/i, analytes: [
    { name: 'ALT', unit: 'U/L', range: '0 - 40' }, { name: 'AST', unit: 'U/L', range: '0 - 40' }, { name: 'Alkaline phosphatase', unit: 'U/L', range: '40 - 130' },
    { name: 'Total bilirubin', unit: 'mg/dL', range: '0.2 - 1.2' }, { name: 'Albumin', unit: 'g/dL', range: '3.5 - 5' }
  ] },
  { match: /renal function|\brft\b/i, analytes: [{ name: 'Creatinine', unit: 'mg/dL', range: '0.5 - 1.1', rangeMale: '0.7 - 1.3' }, { name: 'Urea', unit: 'mg/dL', range: '15 - 45' }] },
  { match: /electrolyte/i, analytes: [
    { name: 'Sodium', unit: 'mmol/L', range: '135 - 145', criticalBelow: 120, criticalAbove: 160 },
    { name: 'Potassium', unit: 'mmol/L', range: '3.5 - 5.1', criticalBelow: 2.8, criticalAbove: 6.2 },
    { name: 'Chloride', unit: 'mmol/L', range: '98 - 107' }
  ] },
  { match: /uric acid/i, analytes: [{ name: 'Uric acid', unit: 'mg/dL', range: '2.4 - 6', rangeMale: '3.4 - 7' }] },
  { match: /calcium/i, analytes: [{ name: 'Calcium, total', unit: 'mg/dL', range: '8.5 - 10.5', criticalBelow: 7, criticalAbove: 13 }, { name: 'Calcium, ionized', unit: 'mmol/L', range: '1.12 - 1.32', criticalBelow: 0.8, criticalAbove: 1.5 }] },
  { match: /c-reactive|\bcrp\b/i, analytes: [{ name: 'CRP', unit: 'mg/L', range: '0 - 5' }] },
  { match: /rheumatoid factor/i, analytes: [{ name: 'Rheumatoid factor', unit: 'IU/mL', range: '0 - 14' }] }
];

export const analytesFor = (testName: string) => LAB_REFERENCE.find(r => r.match.test(testName))?.analytes || [];

const NUMBER = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const toNumber = (s: string) => Number(s.replace(/,/g, ''));

/** A plain number with an optional unit. "3+", "1:160", "2-4 /hpf" and "4,5" are not numbers, so a person reads them. */
export const readNumber = (value: string): number | null => {
  const m = value.trim().match(new RegExp(`^${NUMBER}\\s*(?:[%a-zµμ×/].*)?$`, 'i'));
  return m ? toNumber(m[1]) : null;
};

export const readRange = (range: string): { low?: number; high?: number } | null => {
  const between = range.match(new RegExp(`${NUMBER}\\s*(?:-|–|to)\\s*${NUMBER}`, 'i'));
  if (between) return { low: toNumber(between[1]), high: toNumber(between[2]) };
  const under = range.match(new RegExp(`(?:<|≤|up to|below)\\s*=?\\s*${NUMBER}`, 'i'));
  if (under) return { high: toNumber(under[1]) };
  const over = range.match(new RegExp(`(?:>|≥|above)\\s*=?\\s*${NUMBER}`, 'i'));
  return over ? { low: toNumber(over[1]) } : null;
};

export type Flag = 'Critical low' | 'Low' | 'Normal' | 'High' | 'Critical high' | '';

/** Only the parts that fit the answers so far: the species is asked after a positive malaria film, not after a negative one. */
export const askedFor = <T extends Pick<Analyte, 'name' | 'when'>>(parts: T[], answer: (name: string) => string) => parts.filter(p => !p.when || answer(p.when.name) === p.when.is);

/** Empty when the value or the range cannot be compared. */
export const flagFor = (value: string, range: string, limits: Pick<Analyte, 'criticalBelow' | 'criticalAbove'> = {}): Flag => {
  const n = readNumber(value);
  if (n === null) return '';
  if (limits.criticalBelow !== undefined && n < limits.criticalBelow) return 'Critical low';
  if (limits.criticalAbove !== undefined && n > limits.criticalAbove) return 'Critical high';
  const r = readRange(range);
  if (!r) return '';
  if (r.low !== undefined && n < r.low) return 'Low';
  if (r.high !== undefined && n > r.high) return 'High';
  return 'Normal';
};

/** The reading of one part of a test. Words, and answers of which none is abnormal, have no reading. */
export const readingFor = (value: string, range: string, part: Partial<Analyte> = {}): string => {
  if (part.words) return '';
  if (!part.choices) return flagFor(value, range, part);
  if (!part.range || !part.choices.includes(value)) return '';
  if ((part.normal || [part.range]).includes(value)) return /^(negative|non-reactive)$/i.test(value) ? 'Negative' : 'Normal';
  return part.abnormal || (/^(positive|reactive)$/i.test(value) ? value : 'Abnormal');
};
