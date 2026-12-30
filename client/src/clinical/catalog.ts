import { PrescriptionItem } from '../types';

export interface LabTest { testName: string; price: number; sample: string; category: string; onlyFor?: 'Female' | 'Male' }
export const LAB_TESTS: LabTest[] = [
  { testName: 'Complete Blood Count (CBC) with Diff', price: 250, sample: 'Blood', category: 'Hematology' },
  { testName: 'Blood Film for Malaria (Microscopy)', price: 150, sample: 'Blood', category: 'Parasitology' },
  { testName: 'Rapid Malaria Antigen (RDT)', price: 120, sample: 'Blood', category: 'Parasitology' },
  { testName: 'Widal Agglutination Test (Typhoid)', price: 180, sample: 'Blood', category: 'Serology' },
  { testName: 'Blood Group & Rh Factor', price: 120, sample: 'Blood', category: 'Hematology' },
  { testName: 'ESR (Erythrocyte Sedimentation Rate)', price: 100, sample: 'Blood', category: 'Hematology' },
  { testName: 'Peripheral Blood Film (PBF)', price: 160, sample: 'Blood', category: 'Hematology' },
  { testName: 'Prothrombin Time / INR (PT/INR)', price: 280, sample: 'Blood', category: 'Hematology' },
  { testName: 'Fasting Blood Glucose (FBG)', price: 100, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Random Blood Sugar (RBS)', price: 90, sample: 'Blood', category: 'Chemistry' },
  { testName: 'HbA1c (Glycated Hemoglobin)', price: 350, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Lipid Panel (Cholesterol/Triglycerides)', price: 300, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Liver Function Test (LFT)', price: 350, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Renal Function Test (RFT - Creatinine/Urea)', price: 320, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Serum Electrolytes (Na, K, Cl)', price: 280, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Serum Uric Acid', price: 140, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Serum Calcium (Total / Ionized)', price: 180, sample: 'Blood', category: 'Chemistry' },
  { testName: 'Routine Urinalysis (Microscopy & Dipstick)', price: 150, sample: 'Urine', category: 'Urinalysis' },
  { testName: 'Urine Culture & Sensitivity', price: 400, sample: 'Urine', category: 'Microbiology' },
  { testName: 'Urine Pregnancy Test (hCG)', price: 100, sample: 'Urine', category: 'Reproductive', onlyFor: 'Female' },
  { testName: 'Routine Stool Examination (Ova & Parasites)', price: 140, sample: 'Stool', category: 'Parasitology' },
  { testName: 'H. Pylori Stool Antigen Test', price: 350, sample: 'Stool', category: 'Gastrointestinal' },
  { testName: 'Stool Occult Blood Test (FOBT)', price: 180, sample: 'Stool', category: 'Gastrointestinal' },
  { testName: 'Hepatitis B Surface Antigen (HBsAg)', price: 150, sample: 'Blood', category: 'Serology' },
  { testName: 'Hepatitis C Antibody (Anti-HCV)', price: 180, sample: 'Blood', category: 'Serology' },
  { testName: 'HIV 1/2 Antibody Rapid Screen', price: 100, sample: 'Blood', category: 'Serology' },
  { testName: 'VDRL / Syphilis Rapid Test (RPR)', price: 120, sample: 'Blood', category: 'Serology' },
  { testName: 'C-Reactive Protein (CRP Quantitative)', price: 220, sample: 'Blood', category: 'Immunology' },
  { testName: 'Rheumatoid Factor (RF)', price: 200, sample: 'Blood', category: 'Immunology' },
  { testName: 'Rapid Strep A Swab Test', price: 220, sample: 'Throat Swab', category: 'Microbiology' },
  { testName: 'Throat Swab Culture & Sensitivity', price: 380, sample: 'Throat Swab', category: 'Microbiology' },
  { testName: 'Sputum AFB for Tuberculosis', price: 200, sample: 'Sputum', category: 'Microbiology' },
  { testName: 'Gram Stain Examination', price: 150, sample: 'Fluid / CSF', category: 'Microbiology' },
];

/** The server refuses these too, see sexCheck.ts. A patient recorded as Other is never stopped. */
export const fits = (t: { onlyFor?: string }, sex: string) => !t.onlyFor || sex === 'Other' || t.onlyFor === sex;

export const LAB_PANELS: Array<{ name: string; tests: string[] }> = [
  { name: 'Malaria & Acute Febrile Illness', tests: ['Blood Film for Malaria (Microscopy)', 'Rapid Malaria Antigen (RDT)', 'Complete Blood Count (CBC) with Diff'] },
  { name: 'Typhoid / Enteric Fever', tests: ['Widal Agglutination Test (Typhoid)', 'Complete Blood Count (CBC) with Diff'] },
  { name: 'Urinary Tract Infection (UTI)', tests: ['Routine Urinalysis (Microscopy & Dipstick)', 'Urine Culture & Sensitivity'] },
  { name: 'Gastrointestinal & Parasitic', tests: ['Routine Stool Examination (Ova & Parasites)', 'H. Pylori Stool Antigen Test'] },
  { name: 'Diabetes & Glycemic Check', tests: ['Fasting Blood Glucose (FBG)', 'HbA1c (Glycated Hemoglobin)'] },
  { name: 'Hepatic / Liver Dysfunction', tests: ['Liver Function Test (LFT)', 'Hepatitis B Surface Antigen (HBsAg)'] },
  { name: 'Renal / Kidney Impairment', tests: ['Renal Function Test (RFT - Creatinine/Urea)', 'Serum Electrolytes (Na, K, Cl)'] },
  { name: 'Lipid & Cardiovascular Risk', tests: ['Lipid Panel (Cholesterol/Triglycerides)', 'Fasting Blood Glucose (FBG)'] },
  { name: 'Tuberculosis & Respiratory', tests: ['Sputum AFB for Tuberculosis', 'Complete Blood Count (CBC) with Diff'] },
  { name: 'Antenatal / Prenatal Screen', tests: ['Urine Pregnancy Test (hCG)', 'Blood Group & Rh Factor', 'HIV 1/2 Antibody Rapid Screen', 'VDRL / Syphilis Rapid Test (RPR)'] },
];

export const SCANS: Array<{ modality: 'X-Ray' | 'Ultrasound' | 'CT Scan' | 'MRI' | 'ECG'; name: string; price: number; onlyFor?: 'Female' | 'Male' }> = [
  { modality: 'X-Ray', name: 'Chest PA View (Lungs & Heart)', price: 450 },
  { modality: 'X-Ray', name: 'Plain Abdomen (Erect & Supine)', price: 480 },
  { modality: 'X-Ray', name: 'Lumbar Spine (AP & Lateral)', price: 550 },
  { modality: 'X-Ray', name: 'Pelvis & Hip AP View', price: 450 },
  { modality: 'X-Ray', name: 'Knee Joint (AP & Lateral)', price: 420 },
  { modality: 'X-Ray', name: 'Skull (AP & Lateral)', price: 500 },
  { modality: 'Ultrasound', name: 'Abdominal & Pelvic Ultrasound', price: 600 },
  { modality: 'Ultrasound', name: 'Obstetric / Fetal Ultrasound', price: 500, onlyFor: 'Female' },
  { modality: 'Ultrasound', name: 'Thyroid Ultrasound Scan', price: 550 },
  { modality: 'Ultrasound', name: 'Renal & Urinary Bladder US', price: 520 },
  { modality: 'CT Scan', name: 'Brain CT (Non-Contrast)', price: 2500 },
  { modality: 'CT Scan', name: 'High-Resolution Chest CT (HRCT)', price: 3200 },
  { modality: 'CT Scan', name: 'Abdomen & Pelvis CT with Contrast', price: 3800 },
  { modality: 'MRI', name: 'Brain MRI (With & Without Contrast)', price: 4500 },
  { modality: 'MRI', name: 'Lumbar Spine MRI', price: 4800 },
  { modality: 'MRI', name: 'Knee Joint MRI', price: 4200 },
  { modality: 'ECG', name: '12-Lead Resting Electrocardiogram', price: 300 },
  { modality: 'ECG', name: 'Cardiac Rhythm Strip Analysis', price: 250 },
];

/** Common ICD-10 codes (WHO version). Doctors can also type a diagnosis that is not listed. */
export const DIAGNOSES: Array<{ code: string; name: string }> = [
  { code: 'B50.9', name: 'Plasmodium falciparum malaria' },
  { code: 'B51.9', name: 'Plasmodium vivax malaria' },
  { code: 'B54', name: 'Malaria, unspecified' },
  { code: 'A01.0', name: 'Typhoid fever' },
  { code: 'A75.9', name: 'Typhus fever, unspecified' },
  { code: 'A68.9', name: 'Relapsing fever, unspecified' },
  { code: 'A09', name: 'Gastroenteritis, presumed infectious' },
  { code: 'A06.0', name: 'Acute amoebic dysentery' },
  { code: 'A07.1', name: 'Giardiasis' },
  { code: 'B82.0', name: 'Intestinal worms, unspecified' },
  { code: 'B77.9', name: 'Ascariasis' },
  { code: 'B76.9', name: 'Hookworm disease' },
  { code: 'B65.9', name: 'Schistosomiasis' },
  { code: 'B55.9', name: 'Leishmaniasis' },
  { code: 'A15.0', name: 'Pulmonary tuberculosis, confirmed by sputum' },
  { code: 'A16.2', name: 'Pulmonary tuberculosis, not confirmed' },
  { code: 'B24', name: 'HIV disease, unspecified' },
  { code: 'B18.1', name: 'Chronic hepatitis B' },
  { code: 'A53.9', name: 'Syphilis, unspecified' },
  { code: 'A54.9', name: 'Gonorrhoea, unspecified' },
  { code: 'B37.9', name: 'Candidiasis' },
  { code: 'J06.9', name: 'Acute upper respiratory infection' },
  { code: 'J02.9', name: 'Acute pharyngitis' },
  { code: 'J03.9', name: 'Acute tonsillitis' },
  { code: 'J20.9', name: 'Acute bronchitis' },
  { code: 'J18.9', name: 'Pneumonia' },
  { code: 'J45.9', name: 'Asthma' },
  { code: 'J44.9', name: 'COPD' },
  { code: 'U07.1', name: 'COVID-19' },
  { code: 'H66.9', name: 'Otitis media' },
  { code: 'H10.9', name: 'Conjunctivitis' },
  { code: 'N39.0', name: 'Urinary tract infection' },
  { code: 'N10', name: 'Acute pyelonephritis' },
  { code: 'N20.0', name: 'Kidney stone' },
  { code: 'N18.9', name: 'Chronic kidney disease' },
  { code: 'N76.0', name: 'Acute vaginitis' },
  { code: 'K29.7', name: 'Gastritis' },
  { code: 'K27.9', name: 'Peptic ulcer' },
  { code: 'K21.9', name: 'Gastro-oesophageal reflux' },
  { code: 'K35.8', name: 'Acute appendicitis' },
  { code: 'K80.2', name: 'Gallstones' },
  { code: 'K74.6', name: 'Liver cirrhosis' },
  { code: 'E11.9', name: 'Type 2 diabetes' },
  { code: 'E10.9', name: 'Type 1 diabetes' },
  { code: 'E05.9', name: 'Hyperthyroidism' },
  { code: 'E04.9', name: 'Goitre' },
  { code: 'E86', name: 'Dehydration' },
  { code: 'E46', name: 'Malnutrition, unspecified' },
  { code: 'I10', name: 'Hypertension' },
  { code: 'I50.9', name: 'Heart failure' },
  { code: 'I64', name: 'Stroke, unspecified' },
  { code: 'D50.9', name: 'Iron deficiency anaemia' },
  { code: 'D64.9', name: 'Anaemia, unspecified' },
  { code: 'G43.9', name: 'Migraine' },
  { code: 'G40.9', name: 'Epilepsy' },
  { code: 'G03.9', name: 'Meningitis, unspecified' },
  { code: 'R50.9', name: 'Fever, unspecified' },
  { code: 'R51', name: 'Headache' },
  { code: 'F32.9', name: 'Depressive episode' },
  { code: 'F41.9', name: 'Anxiety disorder' },
  { code: 'M54.5', name: 'Low back pain' },
  { code: 'M19.9', name: 'Osteoarthritis' },
  { code: 'M06.9', name: 'Rheumatoid arthritis' },
  { code: 'L30.9', name: 'Dermatitis' },
  { code: 'B35.9', name: 'Tinea (ringworm)' },
  { code: 'B86', name: 'Scabies' },
  { code: 'L03.9', name: 'Cellulitis' },
  { code: 'L02.9', name: 'Skin abscess' },
  { code: 'T14.1', name: 'Open wound' },
  { code: 'T14.2', name: 'Fracture, unspecified' },
  { code: 'T30.0', name: 'Burn, unspecified' },
  { code: 'Z34.9', name: 'Normal pregnancy care' },
  { code: 'O21.0', name: 'Vomiting in pregnancy, mild' },
  { code: 'Z00.0', name: 'General medical check-up' },
];

export const COMMON_TREATMENTS = [
  'IV fluid', 'Injection', 'Oxygen', 'Nebuliser', 'Wound cleaning and dressing', 'Stitches', 'Removal of stitches',
  'Abscess drainage', 'Splint or cast', 'Urinary catheter', 'Blood transfusion', 'Oral rehydration, observed', 'Observation'
];

type DrugDefault = Omit<PrescriptionItem, 'unitPrice' | 'quantity' | 'dose' | 'frequency'>;
const oral = (medicineName: string, form: string, doseAmount: number, frequencyCode: string, durationDays: number, instructions = ''): DrugDefault => ({
  medicineName, form, route: 'Oral', doseAmount, doseUnit: form === 'Capsule' ? 'capsule' : form === 'Syrup' ? 'ml' : form === 'Sachet' ? 'sachet' : 'tablet', frequencyCode, durationDays, instructions
});

/** Usual adult starting doses. They only pre-fill the form: the doctor confirms every field. */
export const DRUGS: DrugDefault[] = [
  oral('Paracetamol 500mg', 'Tablet', 1, 'TID', 5, 'After food'),
  oral('Ibuprofen 400mg', 'Tablet', 1, 'TID', 5, 'After food'),
  { ...oral('Tramadol 50mg', 'Capsule', 1, 'Q8H', 3, 'May cause drowsiness'), prn: true },
  oral('Amoxicillin 500mg', 'Capsule', 1, 'TID', 7, 'Finish the full course'),
  oral('Amoxicillin 1000mg', 'Tablet', 1, 'BID', 14, 'Finish the full course'),
  oral('Amoxicillin-Clavulanate 625mg (Augmentin)', 'Tablet', 1, 'BID', 7, 'After food. Finish the full course'),
  oral('Erythromycin 250mg', 'Tablet', 1, 'QID', 7, 'Finish the full course'),
  oral('Azithromycin 500mg', 'Tablet', 1, 'OD', 3, 'Finish the full course'),
  oral('Clarithromycin 500mg', 'Tablet', 1, 'BID', 14, 'Finish the full course'),
  oral('Ciprofloxacin 500mg', 'Tablet', 1, 'BID', 10, 'With plenty of water. Finish the full course'),
  oral('Doxycycline 100mg', 'Capsule', 1, 'BID', 7, 'With plenty of water'),
  oral('Metronidazole 400mg (Flagyl)', 'Tablet', 1, 'TID', 7, 'Do not drink alcohol'),
  { medicineName: 'Ceftriaxone 1g vial', form: 'Injection', route: 'IV', doseAmount: 1, doseUnit: 'vial', frequencyCode: 'OD', durationDays: 3, instructions: '' },
  oral('Artemether-Lumefantrine 20/120mg (Coartem)', 'Tablet', 4, 'BID', 3, 'After food. Finish the full course'),
  oral('Omeprazole 20mg', 'Capsule', 1, 'BID', 14, '30 minutes before food'),
  oral('Magnesium-Aluminum Antacid Suspension', 'Syrup', 15, 'TID', 7, 'Shake before use'),
  { ...oral('Oral Rehydration Salts (ORS)', 'Sachet', 1, 'OD', 3, 'Dissolve in 1 litre of clean water'), prn: true },
  oral('Amlodipine 5mg', 'Tablet', 1, 'OD', 30),
  oral('Enalapril Maleate 10mg', 'Tablet', 1, 'OD', 30),
  oral('Metformin 500mg', 'Tablet', 1, 'BID', 30, 'After food'),
  oral('Low-Dose Aspirin 81mg (Cardio)', 'Tablet', 1, 'OD', 30, 'After food'),
  oral('Cetirizine 10mg (Zyrtec)', 'Tablet', 1, 'NOCTE', 10, 'May cause drowsiness'),
  { medicineName: 'Salbutamol Inhaler 100mcg', form: 'Inhaler', route: 'Inhaled', doseAmount: 2, doseUnit: 'puff', frequencyCode: 'Q6H', durationDays: 30, prn: true, instructions: 'Shake before use' },
  oral('Amoxicillin Oral Suspension 250mg/5ml', 'Syrup', 5, 'TID', 7, 'Shake before use. Finish the full course'),
  oral('Paracetamol Syrup 120mg/5ml', 'Syrup', 5, 'Q6H', 4, 'Shake before use'),
  oral('Zinc Sulfate 20mg', 'Tablet', 1, 'OD', 10, 'Dissolve in clean water')
];

/** Starting points for common conditions, from the sets this hospital already used. */
export const RX_SETS: Array<{ name: string; medicines: string[] }> = [
  { name: 'Malaria', medicines: ['Artemether-Lumefantrine 20/120mg (Coartem)', 'Paracetamol 500mg', 'Oral Rehydration Salts (ORS)'] },
  { name: 'Throat or chest infection', medicines: ['Amoxicillin-Clavulanate 625mg (Augmentin)', 'Ibuprofen 400mg'] },
  { name: 'H. pylori ulcer', medicines: ['Omeprazole 20mg', 'Amoxicillin 1000mg', 'Clarithromycin 500mg'] },
  { name: 'Typhoid', medicines: ['Ciprofloxacin 500mg', 'Paracetamol 500mg'] },
  { name: 'Child with infection', medicines: ['Amoxicillin Oral Suspension 250mg/5ml', 'Paracetamol Syrup 120mg/5ml'] },
  { name: 'Hypertension', medicines: ['Amlodipine 5mg', 'Enalapril Maleate 10mg'] }
];

const letters = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const ingredient = (name: string) => name.toLowerCase().split(/[\s(/]/)[0];

/** How each form on the pharmacy's list is counted and usually given. An empty route means the doctor must choose one. */
const FORM_USE: Record<string, { doseUnit: string; route: string }> = {
  Tablet: { doseUnit: 'tablet', route: 'Oral' }, Capsule: { doseUnit: 'capsule', route: 'Oral' }, Syrup: { doseUnit: 'ml', route: 'Oral' }, Sachet: { doseUnit: 'sachet', route: 'Oral' },
  Inhaler: { doseUnit: 'puff', route: 'Inhaled' }, Ointment: { doseUnit: 'application', route: 'Topical' }, Injectable: { doseUnit: 'ampoule', route: '' }, Drops: { doseUnit: 'drop', route: '' }
};

/**
 * What to fill in when a medicine is chosen. The dose, how often and the days come only from DRUGS, for exactly that
 * medicine and strength. Anything else is left empty for the doctor: a guess, or the dose of another strength, looks
 * like advice. `stockForm` is the form on the pharmacy's list.
 */
export const defaultsFor = (medicineName: string, stockForm = ''): DrugDefault => {
  const known = DRUGS.find(d => letters(d.medicineName) === letters(medicineName));
  if (known) return { ...known, medicineName };
  const use = { ...(FORM_USE[stockForm] || { doseUnit: '', route: '' }) };
  if (stockForm === 'Injectable' && /\bvial\b/i.test(medicineName)) use.doseUnit = 'vial';
  if (stockForm === 'Ointment' && /\b(eye|ear|vaginal|rectal)\b/i.test(medicineName)) use.route = '';
  // Advice such as "Do not drink alcohol" is the same for every strength.
  const sameKind = DRUGS.find(d => ingredient(d.medicineName) === ingredient(medicineName) && d.doseUnit === use.doseUnit);
  return { medicineName, form: stockForm, ...use, doseAmount: undefined, frequencyCode: '', durationDays: 0, instructions: sameKind?.instructions || '' };
};
