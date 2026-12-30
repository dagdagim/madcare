// What the database itself must guarantee, checked through the API like any other test here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { call, item, newVisit, ok } from './helpers.mjs';

const medicine = async stockQuantity => ok(await call('pharmacy', 'POST', '/pharmacy/medicines', {
  name: `Test medicine ${Math.random().toString(36).slice(2, 9)}`, category: 'Test', dosageForm: 'Tablet', strength: '1mg', purchasePrice: '1.25', sellingPrice: 2.5, stockQuantity, unknownField: 'dropped'
}), 201);

test('values are saved in their own type and unknown fields are dropped', async () => {
  const med = await medicine('20');
  assert.deepEqual([med.stockQuantity, med.purchasePrice, med.sellingPrice, med.unknownField], [20, 1.25, 2.5, undefined]);
  const more = ok(await call('pharmacy', 'PATCH', `/pharmacy/medicines/${med._id}/restock`, { quantityToAdd: 5, batchNo: 'B1', expiryDate: '2030-01-01' }));
  assert.equal(more.stockQuantity, 25);
  assert.deepEqual(more.batches, [{ batchNo: 'B1', expiryDate: '2030-01-01', quantity: 5 }]);
});

test('a condition can not be hidden in a request', async () => {
  assert.equal((await call(null, 'POST', '/auth/login', { email: { $ne: '' }, password: 'password123' })).status, 401);
  assert.notEqual((await call('receptionist', 'POST', '/visits', { patientId: { $ne: '' }, department: 'General Medicine' })).status, 201);
  assert.deepEqual(ok(await call('receptionist', 'GET', `/patients/search?query=${encodeURIComponent("' or 1=1 --")}`)), []);
  assert.deepEqual(ok(await call('receptionist', 'GET', '/patients/search?query=%25')), [], 'a percent sign is an ordinary letter in a search');
});

test('a record can not point to a patient who does not exist', async () => {
  const r = await call('receptionist', 'POST', '/appointments', { patientId: 'MC-0000', patientName: 'Nobody', department: 'General Medicine', date: '2030-01-01', timeSlot: '09:00', reason: 'Test' });
  assert.notEqual(r.status, 201);
  assert.match(r.data.message, /does not exist/);
});

test('two pharmacists can not hand out the same last tablets', async () => {
  const med = await medicine(15);
  const orders = [];
  for (let i = 0; i < 2; i++) {
    const v = await newVisit();
    const rx = ok(await call('doctor', 'POST', '/pharmacy/prescriptions', { ...v, items: [item(med.name)] }), 201);
    const bill = ok(await call('cashier', 'GET', '/billing/invoices')).find(b => b.orderId === rx.prescriptionId);
    ok(await call('cashier', 'POST', `/billing/invoices/${bill.invoiceId}/pay`, { paymentMethod: 'Cash', paidAmount: bill.patientAmount }));
    orders.push(rx);
  }
  const results = await Promise.all(orders.map(rx => call('pharmacy', 'PATCH', `/pharmacy/prescriptions/${rx.prescriptionId}/dispense`)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal(ok(await call('pharmacy', 'GET', '/pharmacy/medicines')).find(m => m._id === med._id).stockQuantity, 0);
});
