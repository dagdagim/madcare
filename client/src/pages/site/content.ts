export interface SiteDoctor { name: string; role: string; department: string; qualifications: string; fee: string; days: string; hours: string; helpsWith: string[] }

export const DOCTORS: SiteDoctor[] = [
  { name: 'Dr. Samuel Miller, MD', role: 'Consultant physician', department: 'General & Internal Medicine', qualifications: 'MD, FACP', fee: '500 ETB', days: 'Monday to Friday', hours: '8:30 AM to 4:00 PM', helpsWith: ['High blood pressure', 'Diabetes', 'Check-ups', 'Long-term illness'] },
  { name: 'Dr. Elizabeth Hayes, MD', role: 'Head of children’s medicine', department: 'Pediatrics & Child Health', qualifications: 'MD, FAAP', fee: '500 ETB', days: 'Monday to Saturday', hours: '9:00 AM to 3:30 PM', helpsWith: ['Vaccines', 'Growth and nutrition', 'Cough and breathing', 'Newborn care'] },
  { name: 'Dr. Hanna Tadesse, MD', role: 'Senior obstetrician and gynaecologist', department: 'Obstetrics & Maternal Care', qualifications: 'MD, FACOG', fee: '550 ETB', days: 'Tuesday to Saturday', hours: '9:30 AM to 4:30 PM', helpsWith: ['Pregnancy care', 'Ultrasound', 'Surgery', 'Care after birth'] },
  { name: 'Dr. Abel Bekele, MD', role: 'Senior orthopaedic surgeon', department: 'Orthopedics & Trauma Center', qualifications: 'MD, FACS', fee: '650 ETB', days: 'Monday, Wednesday and Friday', hours: '8:30 AM to 2:00 PM', helpsWith: ['Broken bones', 'Joint surgery', 'Back pain', 'Sports injuries'] },
  { name: 'Dr. Marcus Thorne, MD', role: 'Lead radiologist', department: 'Radiology & Imaging Center', qualifications: 'MD, FRCR', fee: '600 ETB', days: 'Monday to Friday', hours: '8:00 AM to 5:00 PM', helpsWith: ['X-ray', 'Ultrasound', 'CT', 'MRI'] },
  { name: 'Dr. Sophia Lin, PharmD', role: 'Director of pharmacy', department: 'Clinical Pharmacy Services', qualifications: 'PharmD, BCPS', fee: '300 ETB', days: 'Monday to Saturday', hours: '8:00 AM to 6:00 PM', helpsWith: ['Medicine review', 'Drug interactions', 'Long-term medicines'] }
];

export const DEPARTMENTS = ['General & Internal Medicine', 'Pediatrics & Child Health', 'Obstetrics & Maternal Care', 'Orthopedics & Trauma Center', 'Radiology & Imaging Center', 'Cardiology & Vascular Wellness', 'Clinical Pharmacy Services'];

export const CONCERNS: Array<{ label: string; note: string; department: string }> = [
  { label: 'Fever or a headache that does not go away', note: 'General medicine', department: 'General & Internal Medicine' },
  { label: 'My child is coughing, or needs a vaccine', note: 'Children’s clinic', department: 'Pediatrics & Child Health' },
  { label: 'Pregnancy check-up or ultrasound', note: 'Maternity', department: 'Obstetrics & Maternal Care' },
  { label: 'Joint pain, or a fracture to review', note: 'Orthopaedics', department: 'Orthopedics & Trauma Center' },
  { label: 'My doctor asked for an X-ray or a scan', note: 'Radiology', department: 'Radiology & Imaging Center' }
];

export const SERVICES: Array<{ name: string; text: string }> = [
  { name: 'General and internal medicine', text: 'Adult check-ups, infections, diabetes, blood pressure and other long-term illness.' },
  { name: 'Children’s health', text: 'Care from newborns to teenagers, with vaccines and growth checks.' },
  { name: 'Maternity', text: 'Check-ups in pregnancy, ultrasound, birth, and care for mother and baby afterwards.' },
  { name: 'Orthopaedics and trauma', text: 'Fracture clinic, joint and spine problems, and sports injuries.' },
  { name: 'Heart health', text: 'ECG, blood pressure clinic and advice to lower your risk.' },
  { name: 'Laboratory', text: 'Blood, urine and infection tests, done in the building.' },
  { name: 'Radiology', text: 'Digital X-ray, ultrasound, CT and MRI, read by a radiologist.' },
  { name: 'Pharmacy', text: 'Your prescription filled here, with directions in English and Amharic.' },
  { name: 'Wards and intensive care', text: 'Beds for men, women, children and mothers, with nurses day and night.' }
];

export const QUESTIONS: Array<{ q: string; a: string }> = [
  { q: 'Do I pay when I book?', a: 'The 100 ETB card fee covers your visits for two months. If you paid it less than two months ago, booking is free. Otherwise you pay it with Chapa when you book, or at reception, also in cash.' },
  { q: 'What happens after I book?', a: 'As soon as the booking is confirmed, you get an appointment number and an SMS with your patient ID. Show either one at reception and come ten minutes early.' },
  { q: 'How do I get my results?', a: 'The laboratory and radiology send them to your doctor’s screen, and the doctor explains them to you.' },
  { q: 'Can I come without a booking?', a: 'Yes. Go to reception. In an emergency, come straight in at any hour. You are treated before you pay.' }
];

export const HOURS: Array<[string, string]> = [['Emergency and intensive care', 'Day and night, every day'], ['Clinics, Monday to Saturday', '8:00 AM to 8:00 PM'], ['Clinics, Sunday', '9:00 AM to 4:00 PM'], ['Laboratory, Monday to Saturday', '7:00 AM to 9:00 PM']];
