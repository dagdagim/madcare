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

const paid = {}, failed = {}, started = {}, texts = [];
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
    if (req.method === 'POST') { amounts[body.tx_ref] = body.amount; started[body.tx_ref] = body; return [200, { data: { checkout_url: `https://checkout.example/${body.tx_ref}` } }]; }
    if (req.method === 'PUT') return [200, {}];
    if (failed[ref] && !paid[ref]) return [200, { data: { status: 'failed', tx_ref: ref } }];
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
const cardEnd = date => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m + 1, Math.min(d, new Date(Date.UTC(y, m + 2, 0)).getUTCDate()))).toISOString().slice(0, 10); };
const textsTo = phone => texts.filter(t => t.to === `+251${phone.slice(1)}`);

test('online: nothing is booked before Chapa confirms, then the number comes by SMS', async () => {
  assert.equal(ok(await call(null, 'GET', '/public/booking')).open, true);
  const patientPhone = phoneNumber();
  const b = ok(await online({ patientPhone, date: day(0), timeSlot: '05:00 PM' }), 201);
  assert.deepEqual([b.amount, b.status, b.appointmentId, b.patientId], [100, 'PENDING', undefined, undefined]);
  const patient = await patientBy(patientPhone);
  const mine = async () => (await appointments()).find(a => a.patientId === patient.patientId);
  assert.equal(await mine(), undefined, 'reception sees no booking yet');
  assert.equal((await bills()).some(i => i.patientId === patient.patientId), false, 'and no bill to collect');
  assert.equal(started[b.txRef].return_url, `http://localhost:3000/?booking=${b.txRef}`, 'Chapa sends the patient back to the website');
  assert.equal(ok(await call('receptionist', 'GET', '/visits/queue')).some(v => v.patientId === patient.patientId), false, 'no visit yet');
  assert.equal(textsTo(patientPhone).length, 0, 'no SMS before the payment');

  // Saying "paid" is not enough.
  ok(await call(null, 'GET', `/public/chapa?trx_ref=${b.txRef}&status=success`));
  assert.equal(await mine(), undefined);
  paid[b.txRef] = 1;
  await Promise.all([...Array(4)].map(() => call(null, 'GET', `/public/chapa?trx_ref=${b.txRef}&status=success`)));
  const done = await mine();
  assert.deepEqual(await state(b.txRef), { status: 'PAID', amount: 100, appointmentId: done.appointmentId, date: day(0), timeSlot: '05:00 PM', texted: true, cardUntil: cardEnd(day(0)) });
  assert.equal(done.status, 'Scheduled', 'on the triage list for today, but nobody has seen them yet');
  assert.equal(ok(await checkIn(done)).status, 'WAITING_TRIAGE');
  assert.equal((await mine()).status, 'Checked-In');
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
  assert.deepEqual((await appointments()).filter(a => a.patientId === patientId).map(a => a.status).sort(), ['Scheduled']);
});

test('without Chapa there is no online booking, and nothing is left behind', async () => {
  const patientPhone = phoneNumber();
  chapaDown = true;
  const refused = await online({ patientPhone });
  chapaDown = false;
  assert.equal(refused.status, 503);
  assert.match(refused.data.message, /reception/);
  const { patientId } = await patientBy(patientPhone);
  assert.deepEqual([(await appointments()).some(a => a.patientId === patientId), (await bills()).find(i => i.patientId === patientId).paymentStatus], [false, 'CANCELLED']);
});

test('a payment counts even when the SMS does not go out', async () => {
  const b = ok(await online(), 201);
  smsDown = true;
  await pay(b.txRef);
  smsDown = false;
  assert.equal((await booking(b.txRef)).status, 'Scheduled');
  assert.equal((await state(b.txRef)).texted, false, 'the page does not claim that a text was sent');
});

test('a failed payment books nothing, and "Try again" pays the same booking once', async () => {
  const patientPhone = phoneNumber(), again = ref => call(null, 'POST', `/public/payments/${ref}/again`);
  const first = ok(await online({ patientPhone }), 201), { patientId } = await patientBy(patientPhone);
  failed[first.txRef] = 1;
  assert.deepEqual(await state(first.txRef), { status: 'PENDING', failed: true });
  chapaDown = true;
  assert.equal((await again(first.txRef)).status, 502, 'no second link while the first may still be paid');
  chapaDown = false;
  const second = ok(await again(first.txRef), 201);
  assert.notEqual(second.txRef, first.txRef);
  assert.equal(second.checkoutUrl, `https://checkout.example/${second.txRef}`);
  assert.equal(started[second.txRef].return_url, `http://localhost:3000/?booking=${second.txRef}`);
  assert.equal((await appointments()).some(a => a.patientId === patientId), false);
  assert.equal((await state(first.txRef)).status, 'CANCELLED');
  await pay(second.txRef);
  assert.equal((await appointments()).filter(a => a.patientId === patientId).length, 1);
  assert.deepEqual(ok(await again(second.txRef)), { txRef: second.txRef, status: 'PAID' }, 'a paid booking is never charged again');
  assert.equal((await again('medcare-guess')).status, 404);

  // Paid a moment before "Try again" was pressed.
  const late = ok(await online(), 201);
  paid[late.txRef] = 1;
  assert.deepEqual(ok(await again(late.txRef)), { txRef: late.txRef, status: 'PAID' });
});

const deskBooking = async (date, timeSlot) => {
  const p = await newVisit({ phone: phoneNumber() });
  const b = ok(await call('receptionist', 'POST', '/appointments', { askFee: true, patientId: p.patientId, patientName: 'x', department: 'General Medicine', date, timeSlot, reason: 'Check' }), 201);
  ok(await call('cashier', 'POST', `/billing/invoices/${b.invoice.invoiceId}/pay`, { paidAmount: 100, paymentMethod: 'Cash' }));
  return b;
};
const noShow = (b, role = 'receptionist') => call(role, 'POST', `/appointments/${b.appointmentId}/no-show`);
const statusOf = async b => [(await appointments()).find(a => a.appointmentId === b.appointmentId).status, b.visitId && (await visit(b.visitId)).status];
const vitals = b => call('nurse', 'POST', '/vitals', { visitId: b.visitId, patientId: b.patientId, temperature: 37, bpSystolic: 120, bpDiastolic: 80, pulse: 80, spO2: 98 });

test('a patient who did not come is taken off the list, and can still come later', async () => {
  const soon = await deskBooking(day(1), '10:00 AM');
  assert.equal((await noShow(soon)).status, 409, 'not before the appointment time');
  const b = await deskBooking(day(-1), '10:00 AM');
  assert.deepEqual(await statusOf(b), ['Scheduled', 'WAITING_TRIAGE']);
  assert.equal((await noShow(b, 'nurse')).status, 403);
  ok(await noShow(b));
  assert.deepEqual(await statusOf(b), ['No-show', 'NO_SHOW'], 'kept, but off reception and triage');
  assert.equal((await noShow(b)).status, 409);
  assert.equal((await call('nurse', 'POST', `/visits/${b.visitId}/call`, { room: 'Room 1' })).status, 409, 'nobody calls them');
  assert.equal(ok(await checkIn(b)).status, 'WAITING_TRIAGE', 'they came after all and do not pay again');
  assert.deepEqual(await statusOf(b), ['Checked-In', 'WAITING_TRIAGE']);

  const seen = await deskBooking(day(-1), '11:00 AM');
  ok(await vitals(seen), 201);
  assert.deepEqual(await statusOf(seen), ['Checked-In', 'WAITING_DOCTOR'], 'seen by the nurse means here');
  assert.equal((await noShow(seen)).status, 409);
});

test('two days after its time a missed booking leaves the list by itself', { timeout: 90000 }, async () => {
  const missed = await deskBooking(day(-3), '10:00 AM'), recent = await deskBooking(day(-1), '10:00 AM'), seen = await deskBooking(day(-3), '11:00 AM');
  ok(await vitals(seen), 201);
  const followUp = async (patientId, date) => ok(await call('receptionist', 'POST', '/appointments', { patientId, patientName: 'x', department: 'General Medicine', date, timeSlot: '09:00 AM', reason: 'Follow-up' }), 201);
  // Only the first has no visit since that day.
  const nobody = ok(await call('receptionist', 'POST', '/patients', { fullName: 'Never Came', age: 30, dob: '1996-01-01', gender: 'Male', phone: phoneNumber(), allergies: [], chronicConditions: [] }), 201);
  const absent = await followUp(nobody.patientId, day(-3)), came = await followUp(missed.patientId, day(-3));
  for (let i = 0; i < 75 && (await statusOf(missed))[0] === 'Scheduled'; i++) await new Promise(r => setTimeout(r, 1000));
  await new Promise(r => setTimeout(r, 1500));
  assert.deepEqual(await statusOf(missed), ['No-show', 'NO_SHOW']);
  assert.deepEqual(await statusOf(recent), ['Scheduled', 'WAITING_TRIAGE'], 'one day is too early');
  assert.deepEqual(await statusOf(seen), ['Checked-In', 'WAITING_DOCTOR']);
  assert.deepEqual([(await statusOf(absent))[0], (await statusOf(came))[0]], ['No-show', 'Checked-In']);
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

const register = async (extra = {}) => ok(await call('receptionist', 'POST', '/patients', { fullName: `Hana ${Math.random().toString(36).slice(2, 8)}`, age: 30, dob: '1996-01-01', gender: 'Female', phone: phoneNumber(), allergies: ['Penicillin'], chronicConditions: [], ...extra }), 201);
const payCard = async p => ok(await call('receptionist', 'POST', '/billing/invoices', { patientId: p.patientId, patientName: p.fullName, items: [{ description: 'Registration and card fee', category: 'Registration', quantity: 1, unitPrice: 100, totalPrice: 100 }], paymentStatus: 'PAID', paymentMethod: 'Cash' }), 201);
const askCode = async who => ok(await call(null, 'POST', '/public/returning/code', { who }));
const codeFor = async phone => { for (let i = 0; i < 40; i++) { const t = textsTo(phone).findLast(x => /is your code/.test(x.message)); if (t) return t.message.match(/\d{6}/)[0]; await new Promise(r => setTimeout(r, 100)); } };
const confirm = (ticket, code) => call(null, 'POST', '/public/returning/confirm', { ticket, code });
const back = (ticket, p, extra) => call(null, 'POST', '/public/appointments', { ticket, patientId: p.patientId, date: day(3), timeSlot: '10:00 AM', reason: 'Check', ...extra });
const file = async id => call('receptionist', 'GET', `/patients/${id}`);

test('a returning patient books into the old file, and a card younger than two months is not paid again', async () => {
  const p = await register();
  await payCard(p);
  assert.equal(ok(await file(p.patientId)).card.until, cardEnd(day(0)));
  const { ticket, ...nothing } = await askCode(p.phone.replace(/^0/, '+251 '));
  assert.deepEqual(nothing, {}, 'the page is told nothing about a file');
  const code = await codeFor(p.phone);
  assert.equal((await back(ticket, p)).status, 410, 'no booking before the code');
  assert.equal((await confirm(ticket, code === '000000' ? '111111' : '000000')).status, 400);
  assert.deepEqual(ok(await confirm(ticket, code)).patients, [{ patientId: p.patientId, fullName: p.fullName, phone: p.phone, cardUntil: cardEnd(day(0)) }]);
  assert.equal((await confirm(ticket, code)).status, 400, 'a code works once');
  assert.equal((await back(ticket, { patientId: 'MC-2026-000001' })).status, 410, 'only the confirmed file');

  const b = ok(await back(ticket, p), 201);
  assert.deepEqual([b.status, b.checkoutUrl, b.cardUntil, b.texted], ['BOOKED', undefined, cardEnd(day(0)), true]);
  const a = (await appointments()).find(x => x.appointmentId === b.appointmentId);
  assert.deepEqual([a.patientId, a.patientName, a.status, a.returning, (await visit(a.visitId)).status], [p.patientId, p.fullName, 'Scheduled', true, 'REGISTERED']);
  assert.equal((await bills()).filter(i => i.patientId === p.patientId).length, 1, 'no new bill');
  const said = textsTo(p.phone).find(t => t.message.includes(b.appointmentId)).message;
  assert.ok(/No fee/.test(said) && !said.includes(p.fullName) && /^[\x20-\x7e]*$/.test(said) && said.length <= 160);
  assert.equal(ok(await checkIn(a)).status, 'WAITING_TRIAGE', 'checked in without paying');
  assert.equal(ok(await call('receptionist', 'GET', `/patients?query=${p.phone}`)).length, 1, 'no second file');

  // The card must still be valid on the day of the visit.
  const late = ok(await back(ticket, p, { date: day(75) }), 201);
  assert.deepEqual([late.status, late.amount], ['PENDING', 100]);
  await pay(late.txRef);
  assert.deepEqual([(await booking(late.txRef)).patientId, (await booking(late.txRef)).cardUntil], [p.patientId, undefined]);

  ok(await back(ticket, p, { date: day(4) }), 201);
  assert.equal((await back(ticket, p, { date: day(4) })).status, 409, 'not twice at the same time');
  ok(await back(ticket, p, { date: day(5) }), 201);
  assert.equal((await back(ticket, p, { date: day(6) })).status, 409, 'a valid card does not fill the calendar');
});

test('a returning patient without a paid card pays the fee, found by number or by name', async () => {
  const p = await register();
  const byNumber = await askCode(p.patientId.toLowerCase().replaceAll('-', ' '));
  ok(await confirm(byNumber.ticket, await codeFor(p.phone)));
  const b = ok(await back(byNumber.ticket, p), 201);
  assert.deepEqual([b.status, b.amount], ['PENDING', 100]);
  await pay(b.txRef);
  assert.equal((await booking(b.txRef)).patientId, p.patientId);
  assert.equal(ok(await file(p.patientId)).card.until, cardEnd(day(0)), 'the new payment starts two new months');

  // Only the last digits, as they are typed after the ready MC-2026.
  const short = await register(), byDigits = await askCode(`MC-${Number(short.patientId.slice(-6))}`);
  assert.deepEqual(ok(await confirm(byDigits.ticket, await codeFor(short.phone))).patients.map(x => x.patientId), [short.patientId]);

  const named = await register();
  const byName = await askCode(`  ${named.fullName.toUpperCase()} `);
  assert.equal(ok(await confirm(byName.ticket, await codeFor(named.phone))).patients[0].patientId, named.patientId);

  // One phone, two people: the code opens both and the patient chooses.
  const phone = phoneNumber(), mother = await register({ phone }), child = await register({ phone, fullName: 'Child Hana', age: 4 });
  const family = await askCode(phone);
  assert.deepEqual(ok(await confirm(family.ticket, await codeFor(phone))).patients.map(x => x.patientId).sort(), [mother.patientId, child.patientId].sort());
  // One name, two phones: the name does not say whose phone it is, so nobody gets a code.
  const [x, y] = [await register({ fullName: 'Common Name' }), await register({ fullName: 'Common Name' })];
  const unclear = await askCode('Common Name');
  await new Promise(r => setTimeout(r, 400));
  assert.deepEqual([textsTo(x.phone).length, textsTo(y.phone).length, typeof unclear.ticket], [0, 0, 'string']);
});

test('nobody learns whether there is a file, and a code cannot be guessed', async () => {
  const unknown = await askCode(phoneNumber()), p = await register(), known = await askCode(p.phone);
  assert.deepEqual(Object.keys(unknown), Object.keys(known));
  const code = await codeFor(p.phone), wrong = code === '123456' ? '654321' : '123456';
  assert.deepEqual((await confirm(unknown.ticket, wrong)).data, (await confirm(known.ticket, wrong)).data);
  for (let i = 0; i < 4; i++) await confirm(known.ticket, wrong);
  assert.equal((await confirm(known.ticket, code)).status, 400, 'five wrong codes close it');
  assert.equal((await online({ patientId: p.patientId, patientName: 'Stranger Here' })).status, 201);
  assert.equal((await appointments()).some(a => a.patientId === p.patientId), false, 'a patient number alone opens nothing');
});

test('without a code reception sees the older file and decides', async () => {
  const p = await register();
  await payCard(p);
  const without = async extra => { const b = ok(await online({ patientPhone: p.phone, patientName: 'Hanna K', who: p.patientId, ...extra }), 201); assert.equal(b.amount, 100, 'the fee is asked, and nothing is said about the card'); await pay(b.txRef); return booking(b.txRef); };
  const decide = (a, same, role = 'receptionist') => call(role, 'POST', `/appointments/${a.appointmentId}/patient`, { same });
  const a = await without();
  assert.notEqual(a.patientId, p.patientId);
  assert.equal(a.possiblePatientId, p.patientId);
  assert.ok(!textsTo(p.phone).some(t => t.message.includes(a.patientId)), 'the number of a file that may go is not sent');
  assert.equal((await decide(a, true, 'nurse')).status, 403);
  const moved = ok(await decide(a, true));
  assert.deepEqual([moved.patientId, moved.patientName, moved.possiblePatientId, (await visit(a.visitId)).patientId], [p.patientId, p.fullName, undefined, p.patientId]);
  assert.equal((await bills()).find(i => i.visitId === a.visitId).patientId, p.patientId);
  assert.equal(ok(await file(a.patientId)).patient.patientId, p.patientId, 'the number of the empty file leads to the older one');
  assert.deepEqual(ok(await call('receptionist', 'GET', `/patients?query=${a.patientId}`)).map(x => x.patientId), [p.patientId], 'searching it finds the older file, and the empty one is off the lists');
  assert.notEqual((await register()).patientId, a.patientId, 'nobody else ever gets that number');
  assert.deepEqual(ok(await file(p.patientId)).patient.allergies, ['Penicillin'], 'the old file is unchanged');
  assert.equal((await decide(a, true)).status, 409);

  const other = await without({ date: day(4) });
  ok(await decide(other, false));
  const kept = (await appointments()).find(x => x.appointmentId === other.appointmentId);
  assert.deepEqual([kept.patientId, kept.possiblePatientId], [other.patientId, undefined]);
  // Already seen under the new file: it is not moved behind the nurse's back.
  const seen = await without({ date: day(0), timeSlot: '11:00 AM', patientName: 'Hanna Third' });
  ok(await vitals(seen), 201);
  assert.equal((await decide(seen, true)).status, 409);
  assert.equal((await appointments()).find(x => x.appointmentId === seen.appointmentId).patientId, seen.patientId);
});

test('codes are limited, for one phone and for one place', async () => {
  const p = await register();
  await askCode(p.phone);
  await codeFor(p.phone);
  await askCode(p.phone);
  await new Promise(r => setTimeout(r, 400));
  assert.equal(textsTo(p.phone).length, 1, 'not two texts within half a minute');
  let status = 200;
  for (let i = 0; i < 25 && status === 200; i++) ({ status } = await call(null, 'POST', '/public/returning/code', { who: 'nobody' }));
  assert.equal(status, 429);
});

test('the card is counted in calendar months', () => {
  const { addMonths } = load('../dist/services/card.js');
  assert.deepEqual([addMonths('2026-12-31', 2), addMonths('2027-12-30', 2), addMonths('2026-10-31', 2), addMonths('2026-11-15', 2)], ['2027-02-28', '2028-02-29', '2026-12-31', '2027-01-15']);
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

test('a booking without its own visit leaves the list when its visit is started, and only once', async () => {
  const p = await register(), other = await register();
  const book = async date => ok(await call('receptionist', 'POST', '/appointments', { patientId: p.patientId, patientName: p.fullName, department: 'General Medicine', date, timeSlot: '09:00 AM', reason: 'Follow-up' }), 201);
  const start = (patientId, appointmentId) => call('receptionist', 'POST', '/visits', { patientId, visitType: 'Outpatient', department: 'General Medicine', reasonForVisit: 'Follow-up', appointmentId });
  const now = async a => (await appointments()).find(x => x.appointmentId === a.appointmentId);
  const a = await book(day(0)), later = await book(day(5));

  // Paying the card fee does not send anyone to triage, so the booking stays.
  const bill = ok(await call('receptionist', 'POST', '/billing/invoices', { patientId: p.patientId, patientName: p.fullName, items: [{ description: 'Card fee', category: 'Registration', quantity: 1, unitPrice: 100, totalPrice: 100 }], paidAmount: 0, paymentStatus: 'UNPAID' }), 201);
  ok(await call('cashier', 'POST', `/billing/invoices/${bill.invoiceId}/pay`, { paidAmount: 100, paymentMethod: 'Cash' }));
  assert.equal((await now(a)).status, 'Scheduled');

  assert.equal((await start(other.patientId, a.appointmentId)).status, 409, 'not with the booking of someone else');
  const tries = await Promise.all([start(p.patientId, a.appointmentId), start(p.patientId, a.appointmentId)]);
  assert.deepEqual(tries.map(t => t.status).sort(), [201, 409], 'two desks make one visit');
  const started = tries.find(t => t.status === 201).data;
  assert.deepEqual([(await now(a)).status, (await now(a)).visitId], ['Checked-In', started.visitId]);
  assert.equal(started.status, 'WAITING_TRIAGE');
  assert.equal((await now(later)).status, 'Scheduled', 'the next booking stays');
});

test('reception lists who is still there, and who was sent on', async () => {
  const desk = async () => { const d = ok(await call('receptionist', 'GET', '/reception/desk')); return { waiting: d.waiting.map(p => p.patientId), sent: d.sent.map(v => v.patientId) }; };
  const where = async id => { const d = await desk(); return [d.waiting.includes(id), d.sent.includes(id)]; };
  const p = await register();
  assert.deepEqual(await where(p.patientId), [true, false]);
  const v = ok(await call('receptionist', 'POST', '/visits', { patientId: p.patientId, visitType: 'Outpatient', department: 'General Medicine', reasonForVisit: 'Fever' }), 201);
  assert.deepEqual(await where(p.patientId), [false, true]);
  assert.ok(ok(await call('nurse', 'GET', '/visits/queue?status=WAITING_TRIAGE')).some(x => x.visitId === v.visitId), 'the nurse has them');
  ok(await vitals(v), 201);
  assert.ok(!ok(await call('nurse', 'GET', '/visits/queue?status=WAITING_TRIAGE')).some(x => x.visitId === v.visitId), 'and then the doctor');
  assert.deepEqual(await where(p.patientId), [false, true]);

  // Booked and paid for today, but not here yet: only on the list of bookings.
  const b = await deskBooking(day(0), '11:30 PM');
  const sent = async () => ok(await call('receptionist', 'GET', '/reception/desk')).sent.some(x => x.visitId === b.visitId);
  assert.equal(await sent(), false);
  ok(await checkIn(b));
  assert.equal(await sent(), true);
  assert.equal((await call('patient', 'GET', '/reception/desk')).status, 403);
});
