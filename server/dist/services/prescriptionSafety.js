"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkPrescription = void 0;
/**
 * Prescription safety checks: allergies, interactions, duplicates, conditions, age and daily maximums.
 *
 * This is a short list of common, well-established problems. It is NOT a full drug database and
 * must be reviewed by the hospital's pharmacist. "high" alerts need a written reason to continue.
 */
const sexCheck_1 = require("./sexCheck");
const GROUPS = {
    penicillin: ['penicillin', 'amoxicillin', 'ampicillin', 'cloxacillin', 'flucloxacillin', 'augmentin', 'clavulan', 'piperacillin'],
    cephalosporin: ['ceftriaxone', 'cefrtiaxone', 'cefixime', 'cephalexin', 'cefalexin', 'cefuroxime', 'cefotaxime', 'ceftazidime', 'cefazolin', 'cefpodoxime'],
    sulfonamide: ['sulfamethoxazole', 'co-trimoxazole', 'cotrimoxazole', 'bactrim', 'sulfadoxine', 'sulfadiazine', 'sulfasalazine'],
    nsaid: ['ibuprofen', 'diclofenac', 'naproxen', 'indomethacin', 'ketorolac', 'meloxicam', 'piroxicam', 'celecoxib'],
    aspirin: ['aspirin', 'acetylsalicylic'],
    macrolide: ['erythromycin', 'clarithromycin', 'azithromycin'],
    quinolone: ['ciprofloxacin', 'levofloxacin', 'norfloxacin', 'moxifloxacin', 'ofloxacin'],
    tetracycline: ['doxycycline', 'tetracycline', 'minocycline'],
    acei: ['enalapril', 'lisinopril', 'captopril', 'ramipril', 'losartan', 'valsartan', 'candesartan'],
    ppi: ['omeprazole', 'pantoprazole', 'esomeprazole', 'lansoprazole', 'rabeprazole'],
    statin: ['simvastatin', 'atorvastatin', 'lovastatin'],
    ssri: ['fluoxetine', 'sertraline', 'paroxetine', 'citalopram', 'escitalopram', 'amitriptyline'],
    opioid: ['tramadol', 'codeine', 'morphine', 'pethidine', 'fentanyl'],
    benzodiazepine: ['diazepam', 'lorazepam', 'midazolam', 'clonazepam', 'alprazolam'],
    betablocker: ['propranolol', 'atenolol', 'metoprolol', 'carvedilol', 'bisoprolol', 'timolol'],
    nitrate: ['nitroglycerin', 'glyceryl trinitrate', 'isosorbide'],
    mineral: ['antacid', 'magnesium', 'aluminum', 'aluminium', 'calcium', 'ferrous', 'iron ', 'zinc'],
    potassium: ['spironolactone', 'potassium chloride', 'amiloride'],
    warfarin: ['warfarin'],
    metronidazole: ['metronidazole', 'flagyl', 'tinidazole'],
    lumefantrine: ['lumefantrine', 'coartem'],
    fluconazole: ['fluconazole', 'ketoconazole', 'itraconazole'],
    digoxin: ['digoxin'],
    methotrexate: ['methotrexate'],
    metformin: ['metformin'],
    sildenafil: ['sildenafil', 'tadalafil'],
    paracetamol: ['paracetamol', 'acetaminophen']
};
const ALLERGY_WORDS = {
    penicillin: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin'],
    cephalosporin: ['cephalosporin', 'ceftriaxone', 'cef'],
    sulfonamide: ['sulfa', 'sulpha', 'sulfonamide', 'cotrimoxazole', 'co-trimoxazole', 'bactrim'],
    nsaid: ['nsaid', 'ibuprofen', 'diclofenac', 'naproxen'],
    aspirin: ['aspirin', 'nsaid'],
    macrolide: ['macrolide', 'erythromycin', 'azithromycin', 'clarithromycin'],
    quinolone: ['quinolone', 'ciprofloxacin'],
    tetracycline: ['tetracycline', 'doxycycline']
};
const INTERACTIONS = [
    ['warfarin', 'nsaid', 'high', 'Serious bleeding risk.'],
    ['warfarin', 'aspirin', 'high', 'Serious bleeding risk.'],
    ['warfarin', 'metronidazole', 'high', 'Raises INR and bleeding risk.'],
    ['warfarin', 'macrolide', 'high', 'Can raise INR and bleeding risk.'],
    ['warfarin', 'quinolone', 'high', 'Can raise INR and bleeding risk.'],
    ['warfarin', 'sulfonamide', 'high', 'Raises INR and bleeding risk.'],
    ['warfarin', 'fluconazole', 'high', 'Raises INR and bleeding risk.'],
    ['methotrexate', 'sulfonamide', 'high', 'Risk of bone marrow suppression.'],
    ['methotrexate', 'nsaid', 'high', 'Methotrexate level can rise to toxic range.'],
    ['nitrate', 'sildenafil', 'high', 'Can cause severe low blood pressure.'],
    ['opioid', 'benzodiazepine', 'high', 'Risk of heavy sedation and slowed breathing.'],
    ['acei', 'potassium', 'high', 'Risk of dangerously high potassium. Check potassium and renal function.'],
    ['digoxin', 'macrolide', 'high', 'Can raise digoxin to a toxic level.'],
    ['statin', 'macrolide', 'high', 'Muscle damage risk, mainly with erythromycin or clarithromycin. Consider pausing the statin.'],
    ['lumefantrine', 'macrolide', 'high', 'Both can prolong the QT interval.'],
    ['lumefantrine', 'quinolone', 'high', 'Both can prolong the QT interval.'],
    ['lumefantrine', 'fluconazole', 'high', 'Can prolong the QT interval.'],
    ['ssri', 'opioid', 'caution', 'Tramadol or pethidine with this medicine can cause serotonin syndrome.'],
    ['acei', 'nsaid', 'caution', 'Can worsen kidney function and blood pressure control.'],
    ['nsaid', 'aspirin', 'caution', 'Higher risk of stomach bleeding.'],
    ['quinolone', 'mineral', 'caution', 'Antacids, iron, calcium and zinc block absorption. Separate the doses by at least 2 hours.'],
    ['tetracycline', 'mineral', 'caution', 'Antacids, iron, calcium and zinc block absorption. Separate the doses by at least 2 hours.']
];
const CONDITIONS = [
    [['gastritis', 'ulcer', 'pud', 'gi bleed'], 'nsaid', 'high', 'can cause stomach bleeding in a patient with gastritis or ulcer disease.'],
    [['gastritis', 'ulcer', 'pud', 'gi bleed'], 'aspirin', 'high', 'can cause stomach bleeding in a patient with gastritis or ulcer disease.'],
    [['kidney', 'renal', 'ckd'], 'nsaid', 'high', 'can worsen kidney disease.'],
    [['kidney', 'renal', 'ckd'], 'metformin', 'high', 'needs an eGFR check in kidney disease (lactic acidosis risk).'],
    [['asthma'], 'betablocker', 'high', 'can trigger bronchospasm in asthma.'],
    [['asthma'], 'nsaid', 'caution', 'can trigger asthma in some patients.'],
    [['hypertension', 'heart failure'], 'nsaid', 'caution', 'can raise blood pressure and cause fluid retention.'],
    [['pregnan'], 'nsaid', 'high', 'should be avoided in pregnancy unless specifically indicated.'],
    [['pregnan'], 'acei', 'high', 'is harmful to the baby.'],
    [['pregnan'], 'tetracycline', 'high', 'affects the baby’s bones and teeth.'],
    [['pregnan'], 'warfarin', 'high', 'is harmful to the baby.'],
    [['pregnan'], 'statin', 'high', 'is not recommended in pregnancy.'],
    [['pregnan'], 'methotrexate', 'high', 'is contraindicated in pregnancy.'],
    [['pregnan'], 'quinolone', 'caution', 'is usually avoided in pregnancy.']
];
const AGE_LIMITS = [
    ['aspirin', 16, 'high', 'Risk of Reye syndrome under 16.'],
    ['tetracycline', 8, 'high', 'Can permanently stain teeth under 8.'],
    ['opioid', 12, 'high', 'Tramadol and codeine are contraindicated under 12.'],
    ['quinolone', 18, 'caution', 'Usually avoided under 18 when an alternative exists.']
];
// Usual adult oral maximum in mg per day.
const DAILY_MAX_MG = {
    paracetamol: 4000, ibuprofen: 2400, diclofenac: 150, tramadol: 400, metformin: 2550, amlodipine: 10, omeprazole: 80
};
const TIMES_PER_DAY = { OD: 1, NOCTE: 1, BID: 2, TID: 3, QID: 4, Q4H: 6, Q6H: 4, Q8H: 3, Q12H: 2, STAT: 1 };
const has = (text, words) => words.some(w => text.includes(w));
const groupsOf = (name) => {
    const text = `${name.toLowerCase()} `;
    return Object.keys(GROUPS).filter(g => has(text, GROUPS[g]));
};
const ingredientOf = (name) => name.toLowerCase().split(/[\s(/,-]/)[0];
const checkPrescription = (items, patient, currentMedicines = []) => {
    const alerts = [];
    const add = (alert) => {
        if (!alerts.some(a => a.message === alert.message && a.medicines.join() === alert.medicines.join()))
            alerts.push(alert);
    };
    const allergies = (patient.allergies || []).map(a => a.toLowerCase().trim()).filter(a => a && !['none', 'none known', 'nil', 'no', 'n/a', 'nkda', 'unknown', 'no allergies', 'no known allergies'].includes(a));
    const conditions = (patient.chronicConditions || []).join(' | ').toLowerCase();
    const all = [
        ...items.map(i => ({ name: String(i.medicineName || ''), isNew: true })),
        ...currentMedicines.map(name => ({ name, isNew: false }))
    ].map(m => ({ ...m, groups: groupsOf(m.name) }));
    items.forEach((item, index) => {
        const { name, groups } = all[index];
        const lower = name.toLowerCase();
        for (const allergy of allergies) {
            const direct = lower.includes(allergy) || (ingredientOf(name).length > 3 && allergy.includes(ingredientOf(name)));
            const sameClass = groups.some(g => ALLERGY_WORDS[g] && has(allergy, ALLERGY_WORDS[g]));
            if (direct || sameClass) {
                add({ severity: 'high', type: 'allergy', medicines: [name], message: `Patient is allergic to ${allergy}. ${name} is the same medicine or drug family.` });
            }
            else if (groups.includes('cephalosporin') && has(allergy, ALLERGY_WORDS.penicillin)) {
                add({ severity: 'caution', type: 'allergy', medicines: [name], message: `Patient is allergic to ${allergy}. Cross-reaction with ${name} is uncommon but possible. Ask how severe the reaction was.` });
            }
        }
        const sex = (0, sexCheck_1.wrongSexMedicine)(name, patient.gender);
        if (sex)
            add({ ...sex, type: 'sex', medicines: [name] });
        for (const [words, group, severity, text] of CONDITIONS) {
            if (groups.includes(group) && has(conditions, words))
                add({ severity, type: 'condition', medicines: [name], message: `${name} ${text}` });
        }
        if (typeof patient.age === 'number') {
            for (const [group, limit, severity, text] of AGE_LIMITS) {
                if (groups.includes(group) && patient.age < limit)
                    add({ severity, type: 'age', medicines: [name], message: `${name}: ${text}` });
            }
            if (patient.age < 12)
                add({ severity: 'caution', type: 'dose', medicines: [name], message: `${name}: patient is ${patient.age}. Confirm the dose by weight (mg/kg).` });
        }
        const strength = lower.match(/(\d+(?:\.\d+)?)\s*(mg|g)\b(?!\s*\/)/);
        const times = TIMES_PER_DAY[item.frequencyCode];
        const max = Object.entries(DAILY_MAX_MG).find(([drug]) => lower.includes(drug));
        const countable = /tab|cap/i.test(item.doseUnit || '');
        if (max && strength && times && countable && Number(item.doseAmount) > 0 && (patient.age ?? 18) >= 12) {
            const daily = Number(strength[1]) * (strength[2] === 'g' ? 1000 : 1) * Number(item.doseAmount) * times;
            if (daily > max[1])
                add({ severity: 'high', type: 'dose', medicines: [name], message: `${name}: ${daily} mg a day is above the usual adult maximum of ${max[1]} mg.` });
        }
    });
    for (let a = 0; a < all.length; a++) {
        for (let b = a + 1; b < all.length; b++) {
            const [x, y] = [all[a], all[b]];
            if (!x.isNew && !y.isNew)
                continue;
            const label = y.isNew ? y.name : `${y.name} (already taking)`;
            if (ingredientOf(x.name) === ingredientOf(y.name)) {
                add({ severity: 'high', type: 'duplicate', medicines: [x.name, label], message: `${x.name} and ${label} are the same medicine.` });
                continue;
            }
            const shared = ['nsaid', 'ppi', 'acei', 'macrolide', 'quinolone', 'penicillin', 'statin', 'betablocker', 'opioid'].find(g => x.groups.includes(g) && y.groups.includes(g));
            if (shared)
                add({ severity: 'caution', type: 'duplicate', medicines: [x.name, label], message: `${x.name} and ${label} belong to the same drug family.` });
            for (const [g1, g2, severity, text] of INTERACTIONS) {
                if ((x.groups.includes(g1) && y.groups.includes(g2)) || (x.groups.includes(g2) && y.groups.includes(g1))) {
                    add({ severity, type: 'interaction', medicines: [x.name, label], message: `${x.name} with ${label}: ${text}` });
                }
            }
        }
    }
    return alerts.sort((p, q) => (p.severity === q.severity ? 0 : p.severity === 'high' ? -1 : 1));
};
exports.checkPrescription = checkPrescription;
