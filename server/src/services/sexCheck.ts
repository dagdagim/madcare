/**
 * Tests, scans and medicines that belong to one sex. A short list that the hospital should review.
 * Tests and scans for the wrong sex are refused, because the test or the recorded sex is wrong.
 * Medicines are a warning that needs a written reason, because a few have uses outside this list.
 * A patient recorded as "Other" is never stopped.
 */
type Sex = 'Female' | 'Male';
const TESTS: Array<[RegExp, Sex]> = [
  [/pregnan|\bhcg\b|obstetric|f(o)?etal|antenatal|prenatal|\bpap\b|cervical (smear|screen|cancer|cytology)|vaginal|uter(us|ine)|ovar(y|ian)|transvaginal/i, 'Female'],
  [/\bpsa\b|prostat|semen|sperm|testic|testis|scrot/i, 'Male']
];
const MEDICINES: Array<[RegExp, Sex, 'high' | 'caution', string]> = [
  [/levonorgestrel|ethinyl|contracepti|medroxyprogesterone|depo-?provera|norethisterone|desogestrel|etonogestrel|implanon|jadelle/i, 'Female', 'high', 'is a contraceptive or female hormone'],
  [/oxytocin|ergometrine|mifepristone|dinoprostone|carbetocin/i, 'Female', 'high', 'is used in childbirth or pregnancy'],
  [/vaginal|pessar/i, 'Female', 'high', 'is used in the vagina'],
  [/clomiphene|clomifene/i, 'Female', 'caution', 'is mainly used for female infertility'],
  [/finasteride|dutasteride/i, 'Male', 'high', 'is for the prostate and can harm an unborn boy'],
  [/tamsulosin|alfuzosin/i, 'Male', 'caution', 'is mainly used for the prostate'],
  [/testosterone/i, 'Male', 'caution', 'is a male hormone']
];
const wrong = (recorded: unknown, needed: Sex) => (recorded === 'Male' || recorded === 'Female') && recorded !== needed;

/** The message for the doctor when a test or scan does not fit the patient, or an empty text. */
export const wrongSexTests = (names: string[], sex: unknown): string => {
  const bad = names.filter(n => TESTS.some(([words, needed]) => words.test(n) && wrong(sex, needed)));
  return bad.length ? `${bad.join(', ')}: not for a ${String(sex).toLowerCase()} patient. If the recorded sex is wrong, correct it first.` : '';
};

export const wrongSexMedicine = (name: string, sex: unknown) => {
  const rule = MEDICINES.find(([words, needed]) => words.test(name) && wrong(sex, needed));
  return rule && { severity: rule[2], message: `${name} ${rule[3]}. This patient is recorded as ${String(sex).toLowerCase()}.` };
};
