"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.flagFor = exports.readRange = exports.readNumber = exports.analytesFor = exports.LAB_REFERENCE = void 0;
const GLUCOSE = { unit: 'mg/dL', criticalBelow: 50, criticalAbove: 450 };
exports.LAB_REFERENCE = [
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
    { match: /calcium/i, analytes: [{ name: 'Calcium, total', unit: 'mg/dL', range: '8.5 - 10.5', criticalBelow: 7, criticalAbove: 13 }] },
    { match: /c-reactive|\bcrp\b/i, analytes: [{ name: 'CRP', unit: 'mg/L', range: '0 - 5' }] },
    { match: /rheumatoid factor/i, analytes: [{ name: 'Rheumatoid factor', unit: 'IU/mL', range: '0 - 14' }] }
];
const analytesFor = (testName) => exports.LAB_REFERENCE.find(r => r.match.test(testName))?.analytes || [];
exports.analytesFor = analytesFor;
const NUMBER = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const toNumber = (s) => Number(s.replace(/,/g, ''));
/** A plain number with an optional unit. "3+", "1:160", "2-4 /hpf" and "4,5" are not numbers, so a person reads them. */
const readNumber = (value) => {
    const m = value.trim().match(new RegExp(`^${NUMBER}\\s*(?:[%a-zµμ×/].*)?$`, 'i'));
    return m ? toNumber(m[1]) : null;
};
exports.readNumber = readNumber;
const readRange = (range) => {
    const between = range.match(new RegExp(`${NUMBER}\\s*(?:-|–|to)\\s*${NUMBER}`, 'i'));
    if (between)
        return { low: toNumber(between[1]), high: toNumber(between[2]) };
    const under = range.match(new RegExp(`(?:<|≤|up to|below)\\s*=?\\s*${NUMBER}`, 'i'));
    if (under)
        return { high: toNumber(under[1]) };
    const over = range.match(new RegExp(`(?:>|≥|above)\\s*=?\\s*${NUMBER}`, 'i'));
    return over ? { low: toNumber(over[1]) } : null;
};
exports.readRange = readRange;
/** Empty when the value or the range cannot be compared. */
const flagFor = (value, range, limits = {}) => {
    const n = (0, exports.readNumber)(value);
    if (n === null)
        return '';
    if (limits.criticalBelow !== undefined && n < limits.criticalBelow)
        return 'Critical low';
    if (limits.criticalAbove !== undefined && n > limits.criticalAbove)
        return 'Critical high';
    const r = (0, exports.readRange)(range);
    if (!r)
        return '';
    if (r.low !== undefined && n < r.low)
        return 'Low';
    if (r.high !== undefined && n > r.high)
        return 'High';
    return 'Normal';
};
exports.flagFor = flagFor;
