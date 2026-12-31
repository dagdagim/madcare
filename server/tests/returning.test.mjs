// Medicine prices, the details that a returning patient keeps, and patients who do not come when called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { call, item, newVisit, ok } from './helpers.mjs';

const name = () => `Testmed ${Math.random().toString(36).slice(2, 8)} 10mg`;
const stock = (extra = {}) => ({ name: name(), category: 'Other', dosageForm: 'Tablet', strength: '10mg', stockQuantity: 100, minStockLevel: 5, purchasePrice: 1, sellingPrice: 2.5, location: 'A1', supplier: 'S', batches: [{ batchNo: 'B1', expiryDate: '2030-01-01', quantity: 100 }], ...extra });
const add = async extra => ok(await call('pharmacy', 'POST', '/pharmacy/medicines', stock(extra)), 201);
const prescribe = async (v, ...items) => ok(await call('doctor', 'POST', '/pharmacy/prescriptions', { ...v, items, overrideReason: 'Test reason' }), 201);
const bills = async rx => ok(await call('cashier', 'GET', '/billing/invoices')).filter(i => i.orderId === rx.prescriptionId && i.paymentStatus !== 'CANCELLED');
const readRx = async rx => ok(await call('pharmacy', 'GET', '/pharmacy/prescriptions')).find(r => r.prescriptionId === rx.prescriptionId);
const give = rx => call('pharmacy', 'PATCH', `/pharmacy/prescriptions/${rx.prescriptionId}/dispense`);
const price = (m, sellingPrice, role = 'pharmacy') => call(role, 'PATCH', `/pharmacy/medicines/${m._id}/price`, { sellingPrice });
const vitals = { temperature: 36.8, bpSystolic: 120, bpDiastolic: 80, pulse: 70, spO2: 98, painScore: 0, triageLevel: 'Routine' };
const again = async patientId => ({ patientId, visitId: ok(await call('receptionist', 'POST', '/visits', { patientId, visitType: 'Outpatient', department: 'General Medicine', reasonForVisit: 'Back again' }), 201).visitId });
const person = async id => ok(await call('nurse', 'GET', `/patients/${id}`)).patient;

test('a medicine always has a price, and the patient pays quantity times price before getting it', async () => {
  for (const sellingPrice of [0, -4, '', undefined]) assert.equal((await call('pharmacy', 'POST', '/pharmacy/medicines', stock({ sellingPrice }))).status, 400, `price ${sellingPrice}`);
  const m = await add();
  const rx = await prescribe(await newVisit(), item(m.name));
  assert.deepEqual([rx.totalPrice, rx.paymentStatus], [37.5, 'UNPAID']);
  const [bill] = await bills(rx);
  assert.deepEqual([bill.patientAmount, bill.items[0].quantity, bill.items[0].unitPrice, bill.items[0].category], [37.5, 15, 2.5, 'Pharmacy']);
  assert.equal((await give(rx)).status, 402);
  ok(await call('cashier', 'POST', `/billing/invoices/${bill.invoiceId}/pay`, { paymentMethod: 'Cash', paidAmount: 37.5 }));
  ok(await give(rx));
});

test('only the pharmacy or an administrator changes a price, and older bills keep theirs', async () => {
  const m = await add();
  const rx = await prescribe(await newVisit(), item(m.name));
  for (const role of ['doctor', 'nurse', 'receptionist']) assert.equal((await price(m, 1, role)).status, 403, role);
  for (const bad of [0, -1, 'abc', null]) assert.equal((await price(m, bad)).status, 400, String(bad));
  assert.equal(ok(await price(m, 4)).sellingPrice, 4);
  assert.equal(ok(await price(m, 5, 'admin')).sellingPrice, 5);
  assert.equal((await bills(rx))[0].patientAmount, 37.5);
  assert.equal((await prescribe(await newVisit(), item(m.name))).totalPrice, 75);
});

test('a medicine bought outside costs nothing here, until our stock can give it', async () => {
  const wanted = name();
  const rx = await prescribe(await newVisit(), item(wanted));
  assert.deepEqual([rx.totalPrice, rx.paymentStatus, (await bills(rx)).length], [0, 'EXEMPT', 0]);
  const move = role => call(role, 'POST', `/pharmacy/prescriptions/${rx.prescriptionId}/from-stock`);
  assert.equal((await move('pharmacy')).status, 409, 'not in stock yet');
  await add({ name: wanted });
  assert.equal((await move('nurse')).status, 403);
  assert.deepEqual([ok(await move('pharmacy')).totalPrice, (await readRx(rx)).paymentStatus], [37.5, 'UNPAID']);
  assert.equal((await move('pharmacy')).status, 409, 'only once');
  const list = await bills(rx);
  assert.deepEqual([list.length, list[0].patientAmount], [1, 37.5]);
  assert.equal((await give(rx)).status, 402);
});

test('adding one medicine from stock changes the open bill, and a paid bill stays', async () => {
  const a = await add(), wanted = name();
  const rx = await prescribe(await newVisit(), item(a.name), item(wanted)), paid = await prescribe(await newVisit(), item(a.name), item(wanted));
  const pay = (await bills(paid))[0];
  ok(await call('cashier', 'POST', `/billing/invoices/${pay.invoiceId}/pay`, { paymentMethod: 'Cash', paidAmount: 37.5 }));
  await add({ name: wanted, sellingPrice: 1 });
  ok(await call('pharmacy', 'POST', `/pharmacy/prescriptions/${rx.prescriptionId}/from-stock`));
  const list = await bills(rx);
  assert.deepEqual([list.length, list[0].patientAmount, list[0].items.length], [1, 52.5, 2]);
  assert.equal((await call('pharmacy', 'POST', `/pharmacy/prescriptions/${paid.prescriptionId}/from-stock`)).status, 409);
  assert.equal((await readRx(paid)).totalPrice, 37.5);
});

test('a returning patient is not asked again', async () => {
  const v = await newVisit();
  ok(await call('nurse', 'POST', '/vitals', { ...v, ...vitals, height: 1.64, weight: 60, bloodGroup: 'O+', details: { allergies: ['Penicillin', ' penicillin ', 'none'], chronicConditions: ['Asthma'], longTermMedicines: ['Metformin 500mg'] } }), 201);
  const p = await person(v.patientId);
  assert.deepEqual([p.bloodGroup, p.heightCm, p.allergies, p.chronicConditions, p.longTermMedicines], ['O+', 164, ['Penicillin'], ['Asthma'], ['Metformin 500mg']]);
  const next = await again(v.patientId);
  ok(await call('nurse', 'POST', '/vitals', { ...next, ...vitals }), 201);
  const same = await person(v.patientId);
  assert.deepEqual([same.bloodGroup, same.heightCm, same.allergies, same.longTermMedicines], ['O+', 164, ['Penicillin'], ['Metformin 500mg']], 'what was not sent is never erased');
  const preview = ok(await call('doctor', 'POST', '/pharmacy/prescriptions/preview', { patientId: v.patientId, items: [item('Paracetamol 500mg')] }));
  assert.ok(preview.activeMedicines.includes('Metformin 500mg'), 'daily medicines are part of the safety check');
  ok(await call('doctor', 'PATCH', `/patients/${v.patientId}/details`, { allergies: [] }));
  assert.deepEqual((await person(v.patientId)).allergies, []);
  assert.equal((await call('receptionist', 'PATCH', `/patients/${v.patientId}/details`, { allergies: ['x'] })).status, 403);
  assert.equal((await call('nurse', 'PATCH', `/patients/${v.patientId}/details`, { heightCm: 900 })).status, 400);
});

test('the height of a child is not kept', async () => {
  const v = await newVisit({ age: 7, dob: '2019-01-01' });
  ok(await call('nurse', 'POST', '/vitals', { ...v, ...vitals, height: 1.2 }), 201);
  assert.equal((await person(v.patientId)).heightCm ?? null, null);
});

const testGroup = async (v, group) => {
  const testName = 'Blood Group & Rh Factor';
  const o = ok(await call('doctor', 'POST', '/laboratory/orders', { ...v, tests: [{ testName, price: 0 }] }), 201);
  return ok(await call('lab', 'PUT', `/laboratory/orders/${o.orderId}/results`, { tests: [{ testName, analytes: [{ name: 'Result', value: group }] }] }));
};

test('a tested blood group fills itself in and a nurse cannot change it', async () => {
  const v = await newVisit({ bloodGroupConfirmedAt: new Date().toISOString() });
  assert.equal((await person(v.patientId)).bloodGroupConfirmedAt ?? null, null, 'reception cannot call it tested');
  await testGroup(v, 'AB-');
  const p = await person(v.patientId);
  assert.equal(p.bloodGroup, 'AB-');
  assert.ok(p.bloodGroupConfirmedAt && p.bloodGroupConfirmedBy);
  const before = ok(await call('nurse', 'GET', `/vitals/visit/${v.visitId}`));
  assert.equal((await call('nurse', 'POST', '/vitals', { ...v, ...vitals, bloodGroup: 'A+' })).status, 409);
  assert.deepEqual(ok(await call('nurse', 'GET', `/vitals/visit/${v.visitId}`)), before, 'nothing is half saved');
  ok(await call('nurse', 'POST', '/vitals', { ...v, ...vitals, bloodGroup: 'AB-' }), 201);

  const second = await testGroup(await again(v.patientId), 'O+');
  assert.match(second.critical.join(), /O\+ does not match AB-/);
  assert.equal((await person(v.patientId)).bloodGroup, 'AB-', 'a second answer never replaces the first by itself');
  const changed = ok(await call('doctor', 'PATCH', `/patients/${v.patientId}/details`, { bloodGroup: 'O+' }));
  assert.deepEqual([changed.bloodGroup, changed.bloodGroupConfirmedAt ?? null], ['O+', null]);
});

test('a patient who does not come stays in the queue and can be called again', async () => {
  const v = await newVisit();
  const skip = () => call('nurse', 'POST', `/visits/${v.visitId}/skip`);
  assert.equal((await skip()).status, 409, 'not called yet');
  ok(await call('nurse', 'POST', `/visits/${v.visitId}/call`, { room: 'Triage' }));
  const early = await skip();
  assert.equal(early.status, 409);
  assert.match(early.data.message, /two minutes/);
  assert.equal((await call(null, 'POST', `/visits/${v.visitId}/skip`)).status, 401);
  const screen = ok(await call(null, 'GET', '/public/display'));
  assert.equal(screen.onScreen, 120000);
  assert.ok(Math.abs(new Date(screen.now) - Date.now()) < 60000);
});

const tests = (v, testName) => call('doctor', 'POST', '/laboratory/orders', { ...v, tests: [{ testName, price: 0 }] });
const scan = (v, bodyPart) => call('doctor', 'POST', '/radiology/orders', { ...v, modality: 'Ultrasound', bodyPart, price: 0 });
const alerts = async (v, medicine) => ok(await call('doctor', 'POST', '/pharmacy/prescriptions/preview', { patientId: v.patientId, items: [item(medicine)] })).alerts.filter(a => a.type === 'sex');

test('the sex must be chosen, is saved as chosen, and can be corrected', async () => {
  const base = { fullName: 'Sex Test', dob: '1990-01-01', age: 36, phone: '+251900000000', allergies: [], chronicConditions: [] };
  for (const gender of [undefined, '', 'male', 'x']) {
    const r = await call('receptionist', 'POST', '/patients', { ...base, gender });
    assert.equal(r.status, 400, String(gender));
    assert.match(r.data.message, /sex/);
  }
  assert.equal((await call(null, 'POST', '/public/appointments', { patientName: 'No Sex', patientPhone: '+251911000999' })).status, 400);
  for (const gender of ['Female', 'Male', 'Other']) assert.equal((await person((await newVisit({ gender })).patientId)).gender, gender);
  const v = await newVisit({ gender: 'Female' });
  const change = (role, body) => call(role, 'PATCH', `/patients/${v.patientId}/details`, body);
  assert.equal(ok(await change('receptionist', { gender: 'Male' })).gender, 'Male');
  assert.equal((await change('receptionist', { gender: 'Male', allergies: ['x'] })).status, 403, 'reception does not change medical details');
  assert.equal((await change('receptionist', { gender: 'nothing' })).status, 400);
  assert.equal((await change('cashier', { gender: 'Female' })).status, 403);
  const log = ok(await call('admin', 'GET', '/admin/audit-logs'));
  assert.ok((log.logs || log).some(l => l.action === 'UPDATE_PATIENT_DETAILS' && /Sex: Female → Male/.test(l.details)));
});

test('a test or scan for the other sex is refused until the record is corrected', async () => {
  const him = await newVisit({ gender: 'Male' }), her = await newVisit({ gender: 'Female' }), other = await newVisit({ gender: 'Other' });
  const no = await tests(him, 'Urine Pregnancy Test (hCG)');
  assert.equal(no.status, 409);
  assert.match(no.data.message, /not for a male patient.*correct it/);
  assert.equal((await scan(him, 'Obstetric / Fetal Ultrasound')).status, 409);
  assert.equal((await tests(her, 'PSA (Prostate Specific Antigen)')).status, 409);
  for (const [v, name] of [[her, 'Urine Pregnancy Test (hCG)'], [other, 'Urine Pregnancy Test (hCG)'], [him, 'PSA (Prostate Specific Antigen)'], [him, 'Urine Culture & Sensitivity']]) ok(await tests(v, name), 201);
  ok(await scan(him, 'Abdominal & Pelvic Ultrasound'), 201);
  ok(await scan(her, 'Obstetric / Fetal Ultrasound'), 201);
  ok(await call('doctor', 'PATCH', `/patients/${him.patientId}/details`, { gender: 'Female' }));
  ok(await tests(him, 'Urine Pregnancy Test (hCG)'), 201);
});

test('a medicine for the other sex needs a written reason', async () => {
  const him = await newVisit({ gender: 'Male' }), her = await newVisit({ gender: 'Female' });
  assert.equal((await alerts(him, 'Levonorgestrel 1.5mg'))[0].severity, 'high');
  assert.equal((await alerts(him, 'Clotrimazole Vaginal 500mg'))[0].severity, 'high');
  assert.equal((await alerts(her, 'Finasteride 5mg'))[0].severity, 'high');
  assert.equal((await alerts(her, 'Tamsulosin 0.4mg'))[0].severity, 'caution');
  assert.deepEqual([await alerts(her, 'Levonorgestrel 1.5mg'), await alerts(him, 'Finasteride 5mg'), await alerts(him, 'Paracetamol 500mg'), await alerts(him, 'Clotrimazole 1% cream')], [[], [], [], []]);
  const send = overrideReason => call('doctor', 'POST', '/pharmacy/prescriptions', { ...him, items: [item('Levonorgestrel 1.5mg')], overrideReason });
  assert.notEqual((await send('')).status, 201);
  ok(await send('Partner treatment, confirmed'), 201);
});

test('the doctor sees the pharmacy list, and only what is missing is bought outside', async () => {
  const full = await add({ stockQuantity: 100 }), few = await add({ stockQuantity: 4 }), out = await add({ stockQuantity: 0, batches: [] });
  const list = ok(await call('doctor', 'GET', '/pharmacy/medicines'));
  for (const m of [full, few, out]) {
    const row = list.find(x => x._id === m._id);
    assert.deepEqual([row.strength, row.dosageForm, row.stockQuantity, row.sellingPrice], ['10mg', 'Tablet', m.stockQuantity, 2.5]);
  }
  const rx = await prescribe(await newVisit(), item(full.name), item(few.name), item(out.name));
  assert.deepEqual(rx.items.map(i => i.fulfilment), ['HOSPITAL', 'EXTERNAL', 'EXTERNAL']);
  assert.equal(rx.totalPrice, 37.5);
  assert.equal((await call('patient', 'GET', '/pharmacy/medicines')).status >= 400, true);
});

test('a stock count is corrected with its shelf and expiry, and the audit log keeps both numbers', async () => {
  const m = await add();
  const fix = (extra = {}, role = 'pharmacy') => call(role, 'PATCH', `/pharmacy/medicines/${m._id}`, { countedFrom: 100, stockQuantity: 37, location: 'C4', batches: [{ batchNo: 'B7', expiryDate: '2029-06-30', quantity: 100 }], ...extra });
  for (const role of ['doctor', 'nurse', 'receptionist', 'cashier']) assert.equal((await fix({}, role)).status, 403, role);
  for (const bad of [{ stockQuantity: -1 }, { stockQuantity: 2.5 }, { stockQuantity: '' }, { stockQuantity: null }, { location: ' ' }, { batches: [] }, { batches: null }, { batches: [{ batchNo: '', expiryDate: '2029-06-30' }] },
    { batches: [{ batchNo: 'B7', expiryDate: '' }] }, { batches: [{ batchNo: 'B7', expiryDate: '2029-02-31' }] }]) assert.equal((await fix(bad)).status, 400, JSON.stringify(bad));
  const saved = ok(await fix());
  assert.deepEqual([saved.stockQuantity, saved.location, saved.sellingPrice, saved.batches], [37, 'C4', 2.5, [{ batchNo: 'B7', expiryDate: '2029-06-30', quantity: 37 }]]);
  const log = ok(await call('admin', 'GET', '/admin/audit-logs')).find(l => l.action === 'CORRECT_STOCK' && l.details.startsWith(m.name));
  assert.equal(log.details, `${m.name}: quantity 100 → 37; shelf A1 → C4; batches B1 until 2030-01-01 → B7 until 2029-06-30`);
});

test('a count is refused when the stock moved while it was made', async () => {
  const m = await add();
  const fix = (countedFrom, stockQuantity) => call('pharmacy', 'PATCH', `/pharmacy/medicines/${m._id}`, { countedFrom, stockQuantity, location: 'A1', batches: m.batches });
  const rx = await prescribe(await newVisit(), item(m.name));
  const [bill] = await bills(rx);
  ok(await call('cashier', 'POST', `/billing/invoices/${bill.invoiceId}/pay`, { paymentMethod: 'Cash', paidAmount: bill.patientAmount }));
  ok(await give(rx));
  const late = await fix(100, 90);
  assert.equal(late.status, 409);
  assert.match(late.data.message, /85/);
  assert.equal(ok(await fix(85, 0)).stockQuantity, 0);
  const now = await Promise.all([fix(0, 5), fix(0, 6)]);
  assert.deepEqual(now.map(r => r.status).sort(), [200, 409], 'only one of two counts at the same time is saved');
});

test('a patient number can be typed as its last digits, and opens exactly that file', async () => {
  const { createRequire } = await import('node:module');
  const { readPatientNumber } = createRequire(import.meta.url)('../dist/services/patientNumber.js');
  for (const typed of ['246', '000246', ' MC-246 ', 'mc246', 'MC 000246']) assert.deepEqual(readPatientNumber(typed), { digits: '000246' }, typed);
  for (const typed of ['MC-2026-000246', 'mc 2026 246', 'MC2026000246', '2026-246']) assert.deepEqual(readPatientNumber(typed), { year: '2026', digits: '000246' }, typed);
  for (const typed of ['0911223344', '0911 223344', '+251911223344', '911223344', '9112233', 'Abebe 246', 'MC-', '', null, 246]) assert.equal(readPatientNumber(typed), null, String(typed));

  const { patientId } = await newVisit();
  const digits = String(Number(patientId.slice(-6))), find = async q => ok(await call('receptionist', 'GET', `/patients?query=${encodeURIComponent(q)}`)).map(p => p.patientId);
  // A phone that holds the same digits comes after the file with that number.
  const other = ok(await call('receptionist', 'POST', '/patients', { fullName: 'Same Digits', dob: '1990-01-01', age: 36, gender: 'Male', phone: `+2519${digits.padStart(8, '0')}`, allergies: [], chronicConditions: [] }), 201);
  const bare = await find(digits);
  assert.equal(bare[0], patientId);
  assert.ok(bare.includes(other.patientId));
  assert.equal(bare.length, new Set(bare).size, 'nobody is listed twice');
  for (const typed of [`MC-${digits}`, `mc-${patientId.slice(3, 7)}-${digits}`, patientId]) assert.deepEqual(await find(typed), [patientId], typed);
  assert.deepEqual(await find('MC-999999'), []);
  assert.ok((await find('Same Digits')).includes(other.patientId), 'names are searched as before');
});
