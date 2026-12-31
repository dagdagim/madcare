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

// One lab order and one bill while nothing is paid, and never the same test twice.
const CBC = 'Complete Blood Count (CBC) with Diff', LFT = 'Liver Function Test (LFT)', RDT = 'Rapid Malaria Antigen (RDT)';
const PRICES = { [CBC]: 250, [LFT]: 350, [RDT]: 120 };
const sendLab = (v, names, extra = {}) => call('doctor', 'POST', '/laboratory/orders', { ...v, tests: names.map(testName => ({ testName, price: PRICES[testName] })), ...extra });
const labOf = async v => ok(await call('lab', 'GET', '/laboratory/orders')).filter(o => o.visitId === v.visitId);
const billsOf = async v => ok(await call('cashier', 'GET', '/billing/invoices')).filter(i => i.visitId === v.visitId && i.orderId?.startsWith('LAB-'));
const names = o => o.tests.map(t => t.testName);

test('a lab test that is ordered and not finished cannot be ordered again in the same visit', async () => {
  const v = await newVisit();
  const first = ok(await sendLab(v, [CBC, LFT]), 201);
  const again = await sendLab(v, [RDT, CBC.toLowerCase()]);
  assert.equal(again.status, 409);
  assert.match(again.data.message, new RegExp(`Already ordered.*${first.orderId}`, 'i'));
  assert.deepEqual(again.data.alreadyOrdered.map(t => t.orderId), [first.orderId]);
  assert.deepEqual((await labOf(v)).map(names), [[CBC, LFT]], 'nothing of the refused list was saved');
  assert.equal((await billsOf(v))[0].patientAmount, 600);

  ok(await call('cashier', 'PATCH', `/laboratory/orders/${first.orderId}/pay`, { paymentMethod: 'Cash' }));
  assert.equal((await sendLab(v, [CBC])).status, 409, 'paid but not finished is still a duplicate');
  ok(await call('lab', 'PUT', `/laboratory/orders/${first.orderId}/results`, { tests: [CBC, LFT].map(testName => ({ testName, resultValue: 'done' })) }));
  const repeat = ok(await sendLab(v, [CBC]), 201);
  assert.notEqual(repeat.orderId, first.orderId, 'after the result the doctor may ask for the test again');
  ok(await sendLab(await newVisit(), [CBC]), 201);
});

test('more tests join the unpaid lab order and its bill', async () => {
  const v = await newVisit();
  const first = ok(await sendLab(v, [CBC, CBC], { sampleType: 'Blood', comments: 'Fasting' }), 201);
  assert.deepEqual(names(first), [CBC], 'the same test twice in one list is one test');
  const joined = ok(await sendLab(v, [LFT], { sampleType: 'Blood, Urine', priority: 'STAT', comments: 'On antibiotics' }));
  assert.equal(joined.orderId, first.orderId);
  assert.deepEqual([names(joined), joined.totalPrice, joined.sampleType, joined.priority, joined.comments], [[CBC, LFT], 600, 'Blood, Urine', 'STAT', 'Fasting; On antibiotics']);
  assert.equal(ok(await sendLab(v, [RDT])).priority, 'STAT', 'a routine test does not make an urgent order slower');
  const [bill, ...others] = await billsOf(v);
  assert.equal(others.length, 0);
  assert.deepEqual([bill.items.length, bill.subtotal, bill.patientAmount, bill.paidAmount, bill.paymentStatus], [3, 720, 720, 0, 'UNPAID']);

  ok(await call('cashier', 'POST', `/billing/invoices/${bill.invoiceId}/pay`, { paidAmount: 720, paymentMethod: 'Cash' }));
  const [paid] = await labOf(v);
  assert.deepEqual([paid.paymentStatus, paid.orderStatus], ['PAID', 'IN_PROGRESS']);
});

test('tests ordered after the payment get their own bill, and a part payment is kept', async () => {
  const v = await newVisit();
  const first = ok(await sendLab(v, [CBC]), 201);
  ok(await call('cashier', 'PATCH', `/laboratory/orders/${first.orderId}/pay`, { paymentMethod: 'Cash' }));
  const second = ok(await sendLab(v, [LFT]), 201);
  assert.notEqual(second.orderId, first.orderId);
  const bill = (await billsOf(v)).find(i => i.orderId === second.orderId);
  ok(await call('cashier', 'POST', `/billing/invoices/${bill.invoiceId}/pay`, { paidAmount: 100, paymentMethod: 'Cash' }));
  assert.equal(ok(await sendLab(v, [RDT])).orderId, second.orderId);
  const after = (await billsOf(v)).find(i => i.orderId === second.orderId);
  assert.deepEqual([after.patientAmount, after.paidAmount, after.paymentStatus], [470, 100, 'PARTIAL']);
  assert.equal((await billsOf(v)).find(i => i.orderId === first.orderId).patientAmount, 250, 'the paid bill is untouched');
});

test('two sends at the same moment make one order, and a payment at that moment never pays for too much', async () => {
  const v = await newVisit();
  assert.deepEqual((await Promise.all([sendLab(v, [CBC]), sendLab(v, [CBC]), sendLab(v, [LFT])])).map(r => r.status).sort(), [200, 201, 409]);
  assert.equal((await labOf(v)).length, 1);
  assert.equal((await billsOf(v))[0].patientAmount, 600);

  for (let i = 0; i < 6; i++) {
    const w = await newVisit();
    const o = ok(await sendLab(w, [CBC]), 201);
    await Promise.all([call('cashier', 'PATCH', `/laboratory/orders/${o.orderId}/pay`, { paymentMethod: 'Cash' }), sendLab(w, [LFT])]);
    const [orders, bills] = [await labOf(w), await billsOf(w)];
    assert.deepEqual(orders.flatMap(names).sort(), [CBC, LFT].sort());
    for (const order of orders) {
      const b = bills.find(x => x.orderId === order.orderId);
      assert.equal(b.patientAmount, order.totalPrice, 'the bill fits the order');
      assert.equal(order.paymentStatus === 'PAID', b.paidAmount === b.patientAmount, 'the lab only starts on what was paid');
    }
  }
});
