// Booking with a fee. Runs after the other files, because it uses both the Chapa and the SMS stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { call, newVisit, ok } from './helpers.mjs';

const load = createRequire(import.meta.url);
const { viaSmsHub } = load('../dist/services/sms.js');
const { chapaStatus } = load('../dist/services/chapa.js');
const { bookingPaidText } = load('../dist/services/bookingText.js');

const paid = {}, texts = [];
let chapaDown = false, smsDown = false, amounts = {};
const listen = (port, reply) => new Promise(done => {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; }).on('end', () => { const [status, data] = reply(req, body && JSON.parse(body)); res.statusCode = status; res.end(JSON.stringify(data)); });
  }).listen(Number(port), '127.0.0.1', () => done(server));
});
let servers;
test.before(async () => {
  servers = [await listen(process.env.CHAPA_STUB_PORT, (req, body) => {
    if (chapaDown) return [503, {}];
    const ref = req.url.split('/').pop();
    if (req.method === 'POST') { amounts[body.tx_ref] = body.amount; return [200, { data: { checkout_url: `https://checkout.example/${body.tx_ref}` } }]; }
    if (req.method === 'PUT') return [200, {}];
    return paid[ref] ? [200, { data: { status: 'success', currency: 'ETB', amount: Number(amounts[ref]), reference: 'CH2', tx_ref: ref } }] : [404, { data: null }];
  }), await listen(process.env.SMS_STUB_PORT, (_req, body) => { if (!smsDown) texts.push(body); return [smsDown ? 500 : 200, { acknowledge: 'success' }]; })];
});
test.after(() => servers.forEach(s => { s.close(); s.closeAllConnections(); }));

const day = n => new Date(Date.now() + 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);
let count = 0;
const phoneNumber = () => `09${String(Date.now() + ++count * 1000).slice(-8)}`;
const online = extra => call(null, 'POST', '/public/appointments', { patientName: 'Online Patient', patientPhone: phoneNumber(), gender: 'Female', age: 30, department: 'General Medicine', date: day(3), timeSlot: '10:00 AM', reason: 'Very private reason', ...extra });
const appointments = async () => ok(await call('receptionist', 'GET', '/appointments'));
const bills = async () => ok(await call('cashier', 'GET', '/billing/invoices'));
const patientBy = async phone => ok(await call('receptionist', 'GET', `/patients?query=${phone}`))[0];
const visit = async id => ok(await call('receptionist', 'GET', '/visits/queue')).find(v => v.visitId === id);
const pay = async txRef => { paid[txRef] = 1; ok(await call(null, 'GET', `/public/chapa?trx_ref=${txRef}&status=success`)); };
const state = async txRef => ok(await call(null, 'GET', `/public/payments/${txRef}`));
const booking = async txRef => { const id = (await state(txRef)).appointmentId; return (await appointments()).find(a => a.appointmentId === id); };
const checkIn = b => call('receptionist', 'POST', `/appointments/${b.appointmentId}/check-in`);
const textsTo = phone => texts.filter(t => t.to === `+251${phone.slice(1)}`);

test('online: nothing is booked before Chapa confirms, then the number comes by SMS', async () => {
  assert.equal(ok(await call(null, 'GET', '/public/booking')).open, true);
  const patientPhone = phoneNumber();
  const b = ok(await online({ patientPhone, date: day(0), timeSlot: '05:00 PM' }), 201);
  assert.deepEqual([b.amount, b.status, b.appointmentId, b.patientId], [100, 'PENDING', undefined, undefined]);
  const patient = await patientBy(patientPhone);
  const mine = async () => (await appointments()).find(a => a.patientId === patient.patientId);
  assert.equal((await mine()).status, 'Awaiting payment');
  assert.equal(ok(await call('receptionist', 'GET', '/visits/queue')).some(v => v.patientId === patient.patientId), false, 'no visit yet');
  assert.equal(textsTo(patientPhone).length, 0, 'no SMS before the payment');

  // Saying "paid" is not enough.
  ok(await call(null, 'GET', `/public/chapa?trx_ref=${b.txRef}&status=success`));
  assert.equal((await mine()).status, 'Awaiting payment');
  paid[b.txRef] = 1;
  await Promise.all([...Array(4)].map(() => call(null, 'GET', `/public/chapa?trx_ref=${b.txRef}&status=success`)));
  const done = await mine();
  assert.deepEqual(await state(b.txRef), { status: 'PAID', appointmentId: done.appointmentId, texted: true });
  assert.equal(done.status, 'Checked-In');
  assert.equal((await visit(done.visitId)).status, 'WAITING_TRIAGE');
  assert.equal(ok(await call('receptionist', 'GET', '/visits/queue')).filter(v => v.patientId === patient.patientId).length, 1, 'one visit, however often Chapa calls');
  const bill = (await bills()).find(i => i.visitId === done.visitId);
  assert.deepEqual([bill.paymentStatus, bill.paymentMethod], ['PAID', 'Chapa']);
  const sent = textsTo(patientPhone);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].message.includes(done.appointmentId) && sent[0].message.includes(patient.patientId));
  assert.ok(!/http|private|General Medicine|Online Patient/.test(sent[0].message), 'no link, name or health detail');
  assert.ok(/^[\x20-\x7e]*$/.test(sent[0].message) && sent[0].message.length <= 129, 'one SMS with the signature');
  assert.equal((await call(null, 'GET', '/public/payments/medcare-guess')).status, 404);
});

test('booked for another day: paid now, on the triage list only when they are here', async () => {
  const b = ok(await online(), 201);
  await pay(b.txRef);
  const a = await booking(b.txRef);
  assert.deepEqual([a.status, (await visit(a.visitId)).status], ['Scheduled', 'REGISTERED']);
  const before = Date.now();
  assert.equal(ok(await checkIn(a)).status, 'WAITING_TRIAGE');
  assert.ok(new Date((await visit(a.visitId)).registrationDate).getTime() >= before - 5000, 'waits from now, not from the day of booking');
  assert.equal(ok(await checkIn(a)).status, 'WAITING_TRIAGE', 'a second click changes nothing');
  assert.equal((await booking(b.txRef)).status, 'Checked-In');
});

test('one paid booking does not confirm another that is not paid', async () => {
  const patientPhone = phoneNumber();
  const one = ok(await online({ patientPhone }), 201);
  ok(await online({ patientPhone }), 201);
  await pay(one.txRef);
  const { patientId } = await patientBy(patientPhone);
  assert.deepEqual((await appointments()).filter(a => a.patientId === patientId).map(a => a.status).sort(), ['Awaiting payment', 'Scheduled']);
});

test('without Chapa there is no online booking, and nothing is left behind', async () => {
  const patientPhone = phoneNumber();
  chapaDown = true;
  const refused = await online({ patientPhone });
  chapaDown = false;
  assert.equal(refused.status, 503);
  assert.match(refused.data.message, /reception/);
  const { patientId } = await patientBy(patientPhone);
  assert.deepEqual([(await appointments()).find(a => a.patientId === patientId).status, (await bills()).find(i => i.patientId === patientId).paymentStatus], ['Cancelled', 'CANCELLED']);
});

test('a payment counts even when the SMS does not go out', async () => {
  const b = ok(await online(), 201);
  smsDown = true;
  await pay(b.txRef);
  smsDown = false;
  assert.equal((await booking(b.txRef)).status, 'Scheduled');
  assert.equal((await state(b.txRef)).texted, false, 'the page does not claim that a text was sent');
});

test('the desk books, asks for the fee, and can still take cash', async () => {
  const phone = phoneNumber(), p = await newVisit({ phone });
  const ask = extra => ({ patientId: p.patientId, patientName: 'x', department: 'General Medicine', date: day(0), timeSlot: '11:00 AM', reason: 'Check', ...extra });
  assert.equal((await call('nurse', 'POST', '/appointments', ask({ askFee: true }))).status, 403);
  // The card fee from registration is still open. It is the same fee.
  const card = ok(await call('receptionist', 'POST', '/billing/invoices', { patientId: p.patientId, patientName: 'x', items: [{ description: 'Card fee', category: 'Registration', quantity: 1, unitPrice: 100, totalPrice: 100 }], paidAmount: 0, paymentStatus: 'UNPAID' }), 201);
  const b = ok(await call('receptionist', 'POST', '/appointments', ask({ askFee: true })), 201);
  assert.equal(b.invoice.invoiceId, card.invoiceId, 'not billed twice');
  assert.equal((await checkIn(b)).status, 409, 'not before the fee is paid');
  ok(await call('cashier', 'POST', `/billing/invoices/${b.invoice.invoiceId}/pay`, { paidAmount: 100, paymentMethod: 'Cash' }));
  assert.equal((await visit(b.visitId)).status, 'WAITING_TRIAGE');
  assert.equal(textsTo(phone).length, 0);

  const c = ok(await call('receptionist', 'POST', '/appointments', ask({ askFee: true, date: day(2) })), 201);
  await pay(c.payment.txRef);
  assert.equal(textsTo(phone).filter(t => t.message.includes(c.appointmentId)).length, 1, 'a Chapa payment at the desk is confirmed by SMS too');
  const free = ok(await call('receptionist', 'POST', '/appointments', ask()), 201);
  assert.deepEqual([free.visitId, free.payment], [undefined, undefined], 'a follow-up has no fee');
});

test('the public page cannot write its own text into the SMS', async () => {
  for (const bad of [{ timeSlot: 'WIN http://bad.example' }, { date: 'http://bad.example' }, { date: day(-1) }]) assert.equal((await online(bad)).status, 400);
});

test('SMSHub: the message goes out in its form, and a refusal is explained without the key', async t => {
  const got = [];
  let answer = [200, { status: 'success', data: {} }];
  const hub = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; }).on('end', () => { got.push([req.url, req.headers.authorization, JSON.parse(body)]); res.statusCode = answer[0]; res.end(JSON.stringify(answer[1])); });
  });
  await new Promise(r => hub.listen(0, '127.0.0.1', r));
  const before = { ...process.env };
  Object.assign(process.env, { SMSHUB_URL: `http://127.0.0.1:${hub.address().port}`, SMS_API_KEY: 'sk_live_pretend' });
  t.after(() => { hub.close(); delete process.env.SMSHUB_URL; delete process.env.SMS_API_KEY; Object.assign(process.env, before); });

  await viaSmsHub('sms')('+251911000001', 'ሰላም');
  assert.deepEqual(got[0], ['/api/sms', 'Bearer sk_live_pretend', { msisdn: '+251911000001', text: 'ሰላም' }]);
  await viaSmsHub('test')('+251911000001', 'x');
  assert.equal(got[1][0], '/api/test', 'the test mode never uses the sending address');
  for (const [reply, says] of [[[402, { status: 'error', error_type: 'insufficient_credits' }], /credit is used up/], [[401, { status: 'error', error_type: 'invalid_api_key', message: 'sk_live_pretend is wrong' }], /refused the key/], [[500, 'broken'], /500/], [[200, { status: 'error', error_type: 'message_rejected' }], /refused the text/]]) {
    answer = reply;
    await assert.rejects(viaSmsHub('sms')('+251911000001', 'x'), e => says.test(e.message) && !e.message.includes('sk_live'));
  }
});

test('a test key on the live system opens only the booking fee, never a bill', () => {
  const before = { ...process.env };
  const state = key => { process.env.CHAPA_SECRET_KEY = key; const { ready, booking, trial } = chapaStatus(); return [ready, booking, trial]; };
  process.env.NODE_ENV = 'production';
  assert.deepEqual([state('CHASECK_TEST-1'), state('CHASECK-1'), state('')], [[false, true, true], [true, true, false], [false, false, false]]);
  process.env.NODE_ENV = 'test';
  assert.deepEqual([state('CHASECK_TEST-1'), state('CHASECK-1')], [[true, true, false], [false, false, false]]);
  for (const k of ['CHAPA_SECRET_KEY', 'NODE_ENV']) if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k];
  assert.match(bookingPaidText({ appointmentId: 'APT-2026-0001', patientId: 'MC-2026-000001', date: '2026-12-31', timeSlot: '10:00 AM' }, 100, true), /TEST/);
});
