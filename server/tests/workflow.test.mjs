// End-to-end check of the clinical workflow against a running API.
// Usage: API_URL=http://localhost:5057/api npm test
// It writes test records, so point it only at a throwaway database.
import test from 'node:test';
import assert from 'node:assert/strict';

import { call, item, newVisit, ok } from './helpers.mjs';

const visitStatus = async v => (await call('doctor', 'GET', '/visits/queue')).data.find(x => x.visitId === v.visitId).status;
const billFor = async orderId => (await call('cashier', 'GET', '/billing/invoices')).data.find(i => i.orderId === orderId);
const pay = async inv => call('cashier', 'POST', `/billing/invoices/${inv.invoiceId}/pay`, { paymentMethod: 'Cash', paidAmount: inv.patientAmount });
const note = { chiefComplaint: 'Fever', diagnoses: [{ name: 'Malaria', code: 'B54', type: 'primary', certainty: 'confirmed' }] };

test('full outpatient visit from triage to pharmacy', async () => {
  const v = await newVisit();
  ok(await call('nurse', 'POST', '/vitals', { ...v, temperature: 38.5, bpSystolic: 110, bpDiastolic: 70, pulse: 98, spO2: 97, painScore: 2, triageLevel: 'Urgent' }), 201);
  assert.equal(await visitStatus(v), 'WAITING_DOCTOR');
  ok(await call('doctor', 'PUT', `/consultations/visit/${v.visitId}`, { ...note, treatments: [{ name: 'IV fluid', details: '1 L over 4 hours' }] }));
  assert.equal(await visitStatus(v), 'IN_CONSULTATION');

  const lab = ok(await call('doctor', 'POST', '/laboratory/orders', { ...v, tests: [{ testName: 'Blood film', price: 150 }] }), 201);
  const rx = ok(await call('doctor', 'POST', '/pharmacy/prescriptions', { ...v, items: [item('Paracetamol 500mg')] }), 201);
  assert.equal(rx.items[0].unitPrice, 20);
  assert.equal(rx.diagnosis, 'Malaria');

  // Results are refused until paid, and paying the lab bill unlocks the lab order only.
  const results = value => ({ tests: [{ testName: 'Blood film', resultValue: value }] });
  assert.equal((await call('lab', 'PUT', `/laboratory/orders/${lab.orderId}/results`, results('Positive'))).status, 402);
  ok(await pay(await billFor(lab.orderId)));
  assert.equal(await visitStatus(v), 'LAB_REQUESTED', 'paying a bill must not send the patient back to triage');
  assert.equal((await call('pharmacy', 'PATCH', `/pharmacy/prescriptions/${rx.prescriptionId}/dispense`)).status, 402, 'medicine is still unpaid');
  assert.equal((await call('lab', 'PUT', `/laboratory/orders/${lab.orderId}/results`, results(' '))).status, 400, 'blank results are refused');
  ok(await call('lab', 'PUT', `/laboratory/orders/${lab.orderId}/results`, results('Positive')));
  assert.equal(await visitStatus(v), 'DOCTOR_REVIEW');

  const blocked = await call('doctor', 'POST', `/consultations/visit/${v.visitId}/complete`, {});
  assert.equal(blocked.status, 409, 'an open treatment is reported before finishing');
  const open = ok(await call('nurse', 'GET', '/treatments/pending')).find(t => t.visitId === v.visitId);
  ok(await call('nurse', 'PATCH', `/treatments/${v.visitId}/${open.treatments[0].treatmentId}/done`));
  const today = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  ok(await call('doctor', 'PUT', `/consultations/visit/${v.visitId}`, { followUpDate: today, treatments: [] }));
  const done = ok(await call('doctor', 'POST', `/consultations/visit/${v.visitId}/complete`, {}));
  assert.equal(done.visit.status, 'PHARMACY');
  assert.equal(done.note.treatments.length, 1, 'a treatment already given stays on record');
  assert.ok(ok(await call('doctor', 'GET', '/appointments')).some(a => a.patientId === v.patientId && a.date === today));

  const stock = async () => (await call('pharmacy', 'GET', '/pharmacy/medicines')).data.find(m => m.name === 'Paracetamol 500mg').stockQuantity;
  const before = await stock();
  ok(await pay(await billFor(rx.prescriptionId)));
  ok(await call('pharmacy', 'PATCH', `/pharmacy/prescriptions/${rx.prescriptionId}/dispense`));
  assert.equal(await stock(), before - 15);
  assert.equal(await visitStatus(v), 'DISCHARGED');
  assert.equal((await call('pharmacy', 'PATCH', `/pharmacy/prescriptions/${rx.prescriptionId}/dispense`)).status, 409, 'cannot dispense twice');
});

test('prescription safety checks', async () => {
  const v = await newVisit({ allergies: ['Penicillin'], chronicConditions: ['Gastritis'] });
  const preview = async items => ok(await call('doctor', 'POST', '/pharmacy/prescriptions/preview', { ...v, items })).alerts;
  const has = (alerts, type, severity) => alerts.some(a => a.type === type && a.severity === severity);
  assert.ok(has(await preview([item('Amoxicillin-Clavulanate 625mg (Augmentin)')]), 'allergy', 'high'));
  assert.ok(has(await preview([item('Ibuprofen 400mg')]), 'condition', 'high'));
  assert.ok(has(await preview([item('Warfarin 5mg'), item('Metronidazole 400mg')]), 'interaction', 'high'));
  assert.ok(has(await preview([item('Paracetamol 500mg'), item('Paracetamol 1g')]), 'duplicate', 'high'));
  assert.ok(has(await preview([item('Paracetamol 500mg', { doseAmount: 3, frequencyCode: 'QID' })]), 'dose', 'high'));
  assert.deepEqual(await preview([item('Paracetamol 500mg', { doseAmount: 2 })]), []);
  assert.deepEqual(await preview([item('Paracetamol 120mg/5ml syrup', { doseAmount: 5, doseUnit: 'ml' })]), []);

  const body = { ...v, items: [item('Amoxicillin 500mg', { quantity: 5 })] };
  assert.equal((await call('doctor', 'POST', '/pharmacy/prescriptions', body)).status, 422);
  const rx = ok(await call('doctor', 'POST', '/pharmacy/prescriptions', { ...body, overrideReason: 'Tolerated amoxicillin last year' }), 201);
  assert.equal(rx.overrideReason, 'Tolerated amoxicillin last year');
  ok(await call('doctor', 'PATCH', `/pharmacy/prescriptions/${rx.prescriptionId}/cancel`, { reason: 'Wrong drug' }));
  assert.equal((await billFor(rx.prescriptionId)).paymentStatus, 'CANCELLED');
  assert.equal((await call('doctor', 'POST', '/pharmacy/prescriptions', { ...v, items: [item('Paracetamol 500mg', { route: '' })] })).status, 400);
});

test('medicine the hospital does not stock is not billed', async () => {
  const v = await newVisit();
  const rx = ok(await call('doctor', 'POST', '/pharmacy/prescriptions', { ...v, items: [item('Paracetamol 500mg'), item('Rareimycin 10mg')] }), 201);
  assert.equal(rx.items[1].fulfilment, 'EXTERNAL');
  assert.equal(rx.totalPrice, 300);
  assert.equal((await billFor(rx.prescriptionId)).items.length, 1);
});

test('payments are validated', async () => {
  const v = await newVisit();
  const lab = ok(await call('doctor', 'POST', '/laboratory/orders', { ...v, tests: [{ testName: 'CBC', price: 250 }] }), 201);
  const inv = await billFor(lab.orderId);
  const send = paidAmount => call('cashier', 'POST', `/billing/invoices/${inv.invoiceId}/pay`, { paidAmount });
  assert.equal((await send(-5)).status, 400);
  assert.equal((await send(9999)).status, 400);
  assert.equal(ok(await send(100)).paymentStatus, 'PARTIAL');
  assert.equal(ok(await send(150)).paymentStatus, 'PAID');
  assert.equal((await send(1)).status, 409);
});

test('patients see only their own file', async () => {
  for (const path of ['/patients', '/pharmacy/prescriptions', '/laboratory/orders', '/billing/invoices', '/appointments', '/patients/MC-2026-000246/chart']) {
    assert.equal((await call('patient', 'GET', path)).status, 403, path);
  }
  const mine = ok(await call('patient', 'GET', '/portal/me'));
  assert.equal(mine.patient.email, 'patient@medcare.com');
  assert.equal((await call('doctor', 'PATCH', '/laboratory/orders/x/pay')).status, 403, 'doctors cannot mark bills as paid');
});

test('a bed cannot be given to two patients', async () => {
  const [a, b] = [await newVisit(), await newVisit()];
  const bed = { wardName: 'Test Ward', roomNo: 'Room 1', bedNo: `Bed ${Date.now()}`, dailyRate: 500 };
  const adm = ok(await call('nurse', 'POST', '/admissions', { ...a, patientName: 'A', ...bed }), 201);
  assert.equal(adm.visitId, a.visitId);
  assert.equal((await call('nurse', 'POST', '/admissions', { ...b, patientName: 'B', ...bed })).status, 409);
});

test('eight desks can register at the same moment', async () => {
  const visits = await Promise.all(Array.from({ length: 8 }, async () => {
    const { patientId } = await newVisit();
    return ok(await call('receptionist', 'POST', '/visits', { patientId, visitType: 'Outpatient', department: 'General Medicine' }), 201);
  }));
  assert.equal(new Set(visits.map(v => v.patientId)).size, 8);
  assert.equal(new Set(visits.map(v => v.queueToken)).size, 8);
});
