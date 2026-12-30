"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.wrongSexMedicine = exports.wrongSexTests = void 0;
const TESTS = [
    [/pregnan|\bhcg\b|obstetric|f(o)?etal|antenatal|prenatal|\bpap\b|cervical (smear|screen|cancer|cytology)|vaginal|uter(us|ine)|ovar(y|ian)|transvaginal/i, 'Female'],
    [/\bpsa\b|prostat|semen|sperm|testic|testis|scrot/i, 'Male']
];
const MEDICINES = [
    [/levonorgestrel|ethinyl|contracepti|medroxyprogesterone|depo-?provera|norethisterone|desogestrel|etonogestrel|implanon|jadelle/i, 'Female', 'high', 'is a contraceptive or female hormone'],
    [/oxytocin|ergometrine|mifepristone|dinoprostone|carbetocin/i, 'Female', 'high', 'is used in childbirth or pregnancy'],
    [/vaginal|pessar/i, 'Female', 'high', 'is used in the vagina'],
    [/clomiphene|clomifene/i, 'Female', 'caution', 'is mainly used for female infertility'],
    [/finasteride|dutasteride/i, 'Male', 'high', 'is for the prostate and can harm an unborn boy'],
    [/tamsulosin|alfuzosin/i, 'Male', 'caution', 'is mainly used for the prostate'],
    [/testosterone/i, 'Male', 'caution', 'is a male hormone']
];
const wrong = (recorded, needed) => (recorded === 'Male' || recorded === 'Female') && recorded !== needed;
/** The message for the doctor when a test or scan does not fit the patient, or an empty text. */
const wrongSexTests = (names, sex) => {
    const bad = names.filter(n => TESTS.some(([words, needed]) => words.test(n) && wrong(sex, needed)));
    return bad.length ? `${bad.join(', ')}: not for a ${String(sex).toLowerCase()} patient. If the recorded sex is wrong, correct it first.` : '';
};
exports.wrongSexTests = wrongSexTests;
const wrongSexMedicine = (name, sex) => {
    const rule = MEDICINES.find(([words, needed]) => words.test(name) && wrong(sex, needed));
    return rule && { severity: rule[2], message: `${name} ${rule[3]}. This patient is recorded as ${String(sex).toLowerCase()}.` };
};
exports.wrongSexMedicine = wrongSexMedicine;
