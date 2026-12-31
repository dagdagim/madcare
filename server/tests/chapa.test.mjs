// Payments with Chapa. The API must run with CHAPA_SECRET_KEY=CHASECK_TEST-x and CHAPA_URL=http://127.0.0.1:$CHAPA_STUB_PORT.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { call, item, newVisit, ok } from './helpers.mjs';

const { chapaStatus } = createRequire(import.meta.url)('../dist/services/chapa.js');
const sent = {}, paid = {}, cancelled = new Set();
let down = false, onCancel = () => undefined;
const chapa = http.createServer((req, res) => {
  let body = '';
  req.on('data', d => { body += d; }).on('end', () => {
    const say = (status, data) => { res.statusCode = status; res.end(JSON.stringify(data)); };
    if (down) return say(503, {});
    if (req.headers.authorization !== 'Bearer CHASECK_TEST-x') return say(401, { message: 'Invalid API Key', status: 'failed', data: null });
    const ref = decodeURIComponent(req.url.split('/').pop());
    if (req.method === 'POST') {
      const p = JSON.parse(body);
      sent[p.tx_ref] = p;
      return p.amount === '13' ? say(400, { message: 'Not today', status: 'failed', data: null }) : say(200, { status: 'success', data: { checkout_url: `https://checkout.example/${p.tx_ref}` } });
    }
    if (req.method === 'PUT') { onCancel(ref); cancelled.add(ref); return say(200, { status: 'success' }); }
    return paid[ref] ? say(200, { status: 'success', data: { status: 'success', currency: 'ETB', amount: Number(sent[ref].amount), reference: 'CH1', tx_ref: ref, ...paid[ref] } })
      : say(404, { message: 'Payment not paid yet', status: null, data: null });
  });
});
test.before(() => new Promise(r => chapa.listen(Number(process.env.CHAPA_STUB_PORT), '127.0.0.1', r)));
test.after(() => { chapa.close(); chapa.closeAllConnections(); });

const PRICE = 260;
const labBill = async () => {
  const v = await newVisit();
  const order = ok(await call('doctor', 'POST', '/laboratory/orders', { ...v, tests: [{ testName: 'Malaria', price: PRICE }] }), 201);
  const find = async () => ok(await call('cashier', 'GET', '/billing/invoices')).find(i => i.orderId === order.orderId);
  return { ...v, order, find, id: (await find()).invoiceId, lab: async () => ok(await call('lab', 'GET', '/laboratory/orders')).find(o => o.orderId === order.orderId) };
};
const start = (id, amount) => call('cashier', 'POST', `/billing/invoices/${id}/chapa`, { amount });
const look = async ref => ok(await call('cashier', 'GET', `/billing/chapa/${ref}`));
const cash = (id, paidAmount) => call('cashier', 'POST', `/billing/invoices/${id}/pay`, { paidAmount, paymentMethod: 'Cash' });
const toGiveBack = async () => ok(await call('cashier', 'GET', '/billing/chapa')).review;

test('a test key never works on the live system, and a live key never on a practice one', () => {
  const before = { ...process.env };
  const state = (key, live) => { process.env.CHAPA_SECRET_KEY = key; process.env.NODE_ENV = live ? 'production' : 'test'; delete process.env.RENDER; return chapaStatus().ready; };
  assert.deepEqual([state('', true), state('CHASECK_TEST-1', true), state('CHASECK-1', true), state('CHASECK_TEST-1', false), state('CHASECK-1', false)], [false, false, true, true, false]);
  Object.assign(process.env, before);
});

test('a bill is paid only when Chapa confirms it, and once', async () => {
  const b = await labBill();
  assert.equal((await call('nurse', 'POST', `/billing/invoices/${b.id}/chapa`, { amount: PRICE })).status, 403);
  for (const bad of [0, -5, PRICE + 1, 'x', 10.001]) assert.equal((await start(b.id, bad)).status, 400, String(bad));
  const { payment } = ok(await start(b.id, PRICE), 201);
  assert.equal(payment.checkoutUrl, `https://checkout.example/${payment.txRef}`);
  assert.equal(ok(await start(b.id, PRICE)).payment.txRef, payment.txRef, 'asking again shows the same link');
  assert.ok(ok(await call('cashier', 'GET', '/billing/chapa')).waiting.some(w => w.invoiceId === b.id && w.amount === PRICE));
  const told = JSON.stringify(sent[payment.txRef]);
  for (const secret of ['Test ', b.patientId, 'Malaria', 'Laboratory']) assert.ok(!told.includes(secret), `Chapa was told ${secret}`);

  // Someone who calls the open address and says "paid" changes nothing.
  ok(await call(null, 'POST', '/public/chapa', { tx_ref: payment.txRef, status: 'success', event: 'charge.success' }));
  ok(await call(null, 'GET', `/public/chapa?trx_ref=unknown&status=success`));
  assert.equal((await b.find()).paymentStatus, 'UNPAID');
  assert.equal((await b.lab()).paymentStatus, 'UNPAID');

  paid[payment.txRef] = {};
  await Promise.all([...Array(5)].map(() => call(null, 'GET', `/public/chapa?trx_ref=${payment.txRef}&status=success`)).concat([...Array(5)].map(() => look(payment.txRef))));
  const bill = await b.find();
  assert.deepEqual([bill.paymentStatus, bill.paidAmount, bill.paymentMethod], ['PAID', PRICE, 'Chapa']);
  assert.ok(bill.receiptId);
  assert.equal((await b.lab()).orderStatus, 'IN_PROGRESS');
  assert.equal((await look(payment.txRef)).payment.reference, 'CH1');
  assert.equal(ok(await call('admin', 'GET', '/admin/audit-logs')).filter(l => l.action === 'PROCESS_PAYMENT' && l.details.includes(b.id)).length, 1);
  assert.equal((await start(b.id, 10)).status, 409);
});

test('part by phone and the rest in cash; a new amount closes the old link', async () => {
  const b = await labBill();
  const first = ok(await start(b.id, 200), 201).payment;
  const second = ok(await start(b.id, 100), 201).payment;
  assert.ok(cancelled.has(first.txRef));
  paid[second.txRef] = {};
  const after = await look(second.txRef);
  assert.deepEqual([after.invoice.paymentStatus, after.invoice.paidAmount], ['PARTIAL', 100]);
  assert.equal(ok(await cash(b.id, PRICE - 100)).paymentStatus, 'PAID');
});

test('cash closes the open link, and does not count when the patient was faster', async () => {
  const b = await labBill();
  const p = ok(await start(b.id, PRICE), 201).payment;
  ok(await cash(b.id, 10));
  assert.ok(cancelled.has(p.txRef));

  const c = await labBill();
  const q = ok(await start(c.id, PRICE), 201).payment;
  onCancel = ref => { if (ref === q.txRef) paid[ref] = {}; }; // paid in the very moment of closing
  assert.equal((await cash(c.id, PRICE)).status, 409);
  assert.equal((await look(q.txRef)).invoice.paymentMethod, 'Chapa');
});

test('money that a bill cannot take is shown to a person, never lost', async () => {
  const late = await labBill(), wrong = await labBill();
  const p = ok(await start(late.id, PRICE), 201).payment, w = ok(await start(wrong.id, PRICE), 201).payment;
  ok(await cash(late.id, PRICE));
  paid[p.txRef] = {};
  assert.equal((await look(p.txRef)).payment.status, 'REVIEW');
  paid[w.txRef] = { amount: 1 };
  assert.equal((await look(w.txRef)).invoice.paymentStatus, 'UNPAID');
  assert.equal((await late.find()).paidAmount, PRICE);
  const waiting = await toGiveBack();
  assert.match(waiting.find(x => x.txRef === p.txRef).note, /already paid/);
  assert.match(waiting.find(x => x.txRef === w.txRef).note, /received 1 ETB instead of 260/);
  assert.equal((await call('receptionist', 'POST', `/billing/chapa/${p.txRef}/refunded`)).status, 403);
  ok(await call('cashier', 'POST', `/billing/chapa/${p.txRef}/refunded`));
  assert.equal((await call('cashier', 'POST', `/billing/chapa/${p.txRef}/refunded`)).status, 409);
  assert.ok(!(await toGiveBack()).some(x => x.txRef === p.txRef));
});


test('cancelling a prescription stops its payment link', async () => {
  const v = await newVisit();
  const rx = ok(await call('doctor', 'POST', '/pharmacy/prescriptions', { ...v, items: [item('Paracetamol 500mg')] }), 201);
  const bill = ok(await call('cashier', 'GET', '/billing/invoices')).find(i => i.orderId === rx.prescriptionId);
  const p = ok(await start(bill.invoiceId, bill.patientAmount), 201).payment;
  ok(await call('doctor', 'PATCH', `/pharmacy/prescriptions/${rx.prescriptionId}/cancel`, { reason: 'Wrong medicine' }));
  assert.ok(cancelled.has(p.txRef));
  paid[p.txRef] = {};
  assert.match((await look(p.txRef)).payment.status, /REVIEW/);
});

test('when Chapa refuses or is down, nothing is stuck and cash still works', async () => {
  const b = await labBill();
  const refused = await start(b.id, 13);
  assert.equal(refused.status, 502);
  assert.match(refused.data.message, /Not today/);
  const p = ok(await start(b.id, PRICE), 201).payment;
  down = true;
  try {
    assert.equal((await call('cashier', 'GET', `/billing/chapa/${p.txRef}`)).status, 502);
    assert.equal((await call('cashier', 'POST', `/billing/chapa/${p.txRef}/cancel`)).status, 502);
    assert.equal((await b.find()).paymentStatus, 'UNPAID');
    assert.equal(ok(await cash(b.id, PRICE)).paymentStatus, 'PAID');
  } finally { down = false; }
  assert.equal(ok(await call('cashier', 'POST', `/billing/chapa/${p.txRef}/cancel`)).payment.status, 'CANCELLED');
});

test('two people pressing at once make one link, and two cash payments at once count once', async () => {
  const b = await labBill();
  const both = await Promise.all([start(b.id, PRICE), start(b.id, PRICE)]);
  const links = new Set(both.map(r => r.data.payment?.txRef).filter(Boolean));
  assert.equal(links.size, 1, JSON.stringify(both.map(r => r.status)));
  const c = await labBill();
  const results = (await Promise.all([cash(c.id, PRICE), cash(c.id, PRICE), cash(c.id, PRICE)])).map(r => r.status).sort();
  assert.deepEqual(results, [200, 409, 409]);
});

test('more lab tests close the open Chapa link, and a bill just paid with Chapa is not changed', async () => {
  const more = (b, testName) => call('doctor', 'POST', '/laboratory/orders', { visitId: b.visitId, patientId: b.patientId, tests: [{ testName, price: 100 }] });
  const b = await labBill();
  const link = ok(await start(b.id, PRICE), 201);
  const ref = link.txRef || link.payment?.txRef;
  assert.equal(ok(await more(b, 'Widal')).orderId, b.order.orderId);
  assert.ok(cancelled.has(ref), 'the old amount can no longer be paid');
  assert.equal((await b.find()).patientAmount, PRICE + 100);

  const c = await labBill();
  const paidLink = ok(await start(c.id, PRICE), 201);
  paid[paidLink.txRef || paidLink.payment?.txRef] = {};
  const own = ok(await more(c, 'Widal'), 201);
  assert.notEqual(own.orderId, c.order.orderId);
  assert.equal((await c.find()).patientAmount, PRICE);
});
