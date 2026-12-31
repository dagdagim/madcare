// Lab flags, room calls, ward medicines, SMS reminders and the monthly ministry report.
// The SMS test needs the API to run with SMS_PROVIDER=http and SMS_URL=http://127.0.0.1:$SMS_STUB_PORT.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { call, item, newVisit, ok } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { analytesFor, flagFor, readNumber, readRange } = require('../dist/services/labReference.js');
const { dueTimes } = require('../dist/services/wardSchedule.js');
const HOUR = 3600000;
const localDay = (shift = 0) => new Date(Date.now() + 3 * HOUR + shift * 24 * HOUR).toISOString().slice(0, 10);
const span = () => `from=${encodeURIComponent(new Date(Date.now() - 24 * HOUR).toISOString())}&to=${encodeURIComponent(new Date(Date.now() + 48 * HOUR).toISOString())}`;
const bed = () => ({ wardName: 'Pediatric Ward', roomNo: `Room ${Math.random().toString(36).slice(2, 7)}`, bedNo: 'Bed 01', dailyRate: 550 });
const admit = async (patient = {}) => {
  const v = await newVisit(patient);
  return { ...v, ...ok(await call('doctor', 'POST', '/admissions', { patientId: v.patientId, ...bed() }), 201) };
};
const order = (extra = {}) => ({ medicineName: 'Paracetamol 500mg', dose: '1 tablet', doseAmount: 1, doseUnit: 'tablet', route: 'Oral', frequency: 'Twice a day', frequencyCode: 'BID', durationDays: 3, ...extra });

test('numbers are compared with their range, and only real numbers', () => {
  assert.equal(flagFor('5.2', '3.5 - 5.1'), 'High');
  assert.equal(flagFor('3.5', '3.5 - 5.1'), 'Normal', 'the limits themselves are normal');
  assert.equal(flagFor('6.3', '3.5 - 5.1', { criticalAbove: 6.2 }), 'Critical high');
  assert.equal(flagFor('12,500', '4,000 - 10,000 /µL'), 'High');
  assert.equal(flagFor('210 mg/dL', '< 200'), 'High');
  assert.equal(flagFor('35', '> 40'), 'Low');
  for (const words of ['3+', '1:160', '2-4 /hpf', '4,5', 'Positive', '']) assert.equal(readNumber(words), null, `"${words}" must be read by a person`);
});

test('a critical result reaches the ordering doctor and stays until confirmed', async () => {
  const v = await newVisit();
  const lab = ok(await call('doctor', 'POST', '/laboratory/orders', { ...v, tests: [{ testName: 'Serum Electrolytes (Na, K, Cl)', price: 0 }] }), 201);
  const form = ok(await call('lab', 'GET', `/laboratory/reference?tests=${encodeURIComponent('Serum Electrolytes (Na, K, Cl)')}`))['Serum Electrolytes (Na, K, Cl)'];
  assert.deepEqual(form.map(a => a.name), ['Sodium', 'Potassium', 'Chloride']);
  const analytes = [['Sodium', '138', '135 - 145'], ['Potassium', '6.9', '3.5 - 5.1'], ['Chloride', '96', '98 - 107']].map(([name, value, range]) => ({ name, value, range, flag: 'Normal' }));
  const done = ok(await call('lab', 'PUT', `/laboratory/orders/${lab.orderId}/results`, { tests: [{ testName: 'Serum Electrolytes (Na, K, Cl)', analytes }] }));
  assert.deepEqual(done.tests[0].analytes.map(a => a.flag), ['Normal', 'Critical high', 'Low'], 'the browser cannot call a critical value normal');
  assert.equal(done.tests[0].flag, 'Critical high');
  assert.deepEqual(done.critical, ['Potassium 6.9 mmol/L']);
  assert.equal((await call('lab', 'PUT', `/laboratory/orders/${lab.orderId}/results`, { tests: [{ testName: 'Serum Electrolytes (Na, K, Cl)', analytes }] })).status, 409, 'sent results cannot be replaced silently');
  const waiting = async () => ok(await call('doctor', 'GET', '/laboratory/critical')).some(o => o.orderId === lab.orderId);
  assert.ok(await waiting());
  assert.equal((await call('nurse', 'POST', `/laboratory/orders/${lab.orderId}/acknowledge`)).status, 403);
  assert.ok(ok(await call('doctor', 'POST', `/laboratory/orders/${lab.orderId}/acknowledge`)).acknowledgedAt);
  assert.equal(await waiting(), false);
});

test('calling a patient shows a token and a room, never a name', async () => {
  const v = await newVisit({ fullName: 'Private Person' });
  assert.equal((await call('doctor', 'POST', `/visits/${v.visitId}/call`, { room: ' ' })).status, 400);
  assert.equal((await call(null, 'POST', `/visits/${v.visitId}/call`, { room: 'Room 3' })).status, 401);
  const called = ok(await call('doctor', 'POST', `/visits/${v.visitId}/call`, { room: 'Room 3' }));
  const screen = ok(await call(null, 'GET', '/public/display'));
  assert.equal(screen.calls[0].token, called.token);
  assert.equal(screen.calls[0].room, 'Room 3');
  assert.deepEqual(Object.keys(screen.calls[0]).sort(), ['calledAt', 'room', 'token']);
  assert.ok(!JSON.stringify(screen).includes('Private') && !JSON.stringify(screen).includes(v.patientId));
});

test('dose times follow hospital time and stop when the order stops', () => {
  const base = { frequencyCode: 'BID', times: ['08:00', '20:00'], startAt: '2026-12-01T06:00:00Z', endAt: '2026-12-03T06:00:00Z' };
  const all = dueTimes(base, new Date('2026-11-30T00:00:00Z'), new Date('2026-12-10T00:00:00Z')).map(d => d.toISOString());
  assert.deepEqual(all, ['2026-12-01T17:00:00.000Z', '2026-12-02T05:00:00.000Z', '2026-12-02T17:00:00.000Z', '2026-12-03T05:00:00.000Z'], '8:00 in Addis Ababa is 5:00 UTC');
  assert.equal(dueTimes({ ...base, stoppedAt: '2026-12-02T10:00:00Z' }, new Date('2026-11-30'), new Date('2026-12-10')).length, 2);
  assert.equal(dueTimes({ ...base, prn: true }, new Date('2026-11-30'), new Date('2026-12-10')).length, 0);
});

test('ward medicines: ordered safely, given once, and explained when not given', async () => {
  const a = await admit({ allergies: ['Penicillin'] });
  const url = `/admissions/${a.admissionId}/medicines`;
  assert.equal((await call('nurse', 'POST', url, order())).status, 403, 'only doctors order');
  const unsafe = order({ medicineName: 'Amoxicillin 500mg', dose: '1 capsule', frequencyCode: 'TID', frequency: '3 times a day' });
  assert.equal((await call('doctor', 'POST', url, unsafe)).status, 422);
  const kept = ok(await call('doctor', 'POST', url, { ...unsafe, overrideReason: 'Has taken this before without a problem' }), 201);
  assert.equal(kept.overrideReason, 'Has taken this before without a problem');
  assert.ok(kept.safetyAlerts.some(x => x.type === 'allergy'));
  assert.equal((await call('doctor', 'POST', url, order({ times: ['08:00'] }))).status, 400, 'twice a day needs two times');

  const now = ok(await call('doctor', 'POST', url, order({ frequencyCode: 'STAT', frequency: 'One dose now' })), 201);
  const due = ok(await call('nurse', 'GET', '/ward/doses/due')).find(d => d.orderNo === now.orderNo);
  assert.equal(due.state, 'DUE');
  assert.deepEqual(due.allergies, ['Penicillin']);
  const dose = `/ward/medicines/${now.orderNo}/doses`;
  assert.equal((await call('doctor', 'POST', dose, { scheduledFor: due.scheduledFor, status: 'GIVEN' })).status, 403);
  assert.equal((await call('nurse', 'POST', dose, { scheduledFor: due.scheduledFor, status: 'REFUSED' })).status, 400, 'a refused dose needs a reason');
  const twice = await Promise.all([1, 2].map(() => call('nurse', 'POST', dose, { scheduledFor: due.scheduledFor, status: 'GIVEN' })));
  assert.deepEqual(twice.map(r => r.status).sort(), [201, 409], 'two nurses cannot give the same dose');
  assert.equal((await call('nurse', 'POST', dose, { scheduledFor: new Date(Date.now() + 5 * HOUR).toISOString(), status: 'GIVEN' })).status, 400);
  const fixed = ok(await call('nurse', 'POST', dose, { scheduledFor: due.scheduledFor, status: 'REFUSED', reason: 'Patient spat it out', correct: true }));
  assert.equal(fixed.corrections[0].status, 'GIVEN', 'the first record is kept');

  const prn = ok(await call('doctor', 'POST', url, order({ medicineName: 'Tramadol 50mg', prn: true, frequencyCode: 'Q8H', frequency: 'Every 8 hours' })), 201);
  ok(await call('nurse', 'POST', `/ward/medicines/${prn.orderNo}/doses`, { status: 'GIVEN' }), 201);
  assert.equal((await call('nurse', 'POST', `/ward/medicines/${prn.orderNo}/doses`, { status: 'GIVEN' })).status, 409, 'too soon after the last dose');

  const early = ok(await call('nurse', 'GET', `${url}?${span()}`)).orders.find(o => o.orderNo === kept.orderNo).doses.find(d => d.state === 'UPCOMING');
  assert.equal((await call('nurse', 'POST', `/ward/medicines/${kept.orderNo}/doses`, { scheduledFor: early.scheduledFor, status: 'GIVEN' })).status, 409, 'too early');
  ok(await call('doctor', 'PATCH', `/ward/medicines/${kept.orderNo}/stop`, { reason: 'Changed to erythromycin' }));
  assert.equal(ok(await call('nurse', 'GET', `${url}?${span()}`)).orders.find(o => o.orderNo === kept.orderNo).doses.filter(d => d.state === 'UPCOMING').length, 0);
});

test('the ministry report counts this month by age, sex and outcome', async () => {
  const url = `/reports/ministry?from=${localDay(-20)}&to=${localDay()}`;
  assert.equal((await call('nurse', 'GET', url)).status, 403);
  assert.equal((await call('admin', 'GET', '/reports/ministry?from=x&to=y')).status, 400);
  const before = ok(await call('admin', 'GET', url));
  const child = { dob: localDay(-3 * 365), age: 3, gender: 'Male' };
  const v = await newVisit(child);
  ok(await call('receptionist', 'POST', '/visits', { patientId: v.patientId, visitType: 'Outpatient', department: 'General Medicine', reasonForVisit: 'Back again' }), 201);
  ok(await call('doctor', 'PUT', `/consultations/visit/${v.visitId}`, { chiefComplaint: 'Fever', diagnoses: [{ name: 'Test fever', code: 'X99', type: 'primary', certainty: 'suspected' }] }));
  ok(await call('doctor', 'POST', `/consultations/visit/${v.visitId}/complete`, {}));
  const a = await admit(child);
  assert.equal((await call('doctor', 'PATCH', `/admissions/${a.admissionId}/discharge`, {})).status, 400, 'the outcome must be chosen');
  ok(await call('doctor', 'PATCH', `/admissions/${a.admissionId}/discharge`, { outcome: 'DIED', diagnosis: 'Test sepsis', diagnosisCode: 'X98' }));
  assert.equal((await call('doctor', 'PATCH', `/admissions/${a.admissionId}/discharge`, { outcome: 'DIED', diagnosis: 'x' })).status, 409);

  const after = ok(await call('admin', 'GET', url));
  const more = (get) => (get(after) || 0) - (get(before) || 0);
  assert.equal(more(r => r.visits.new['Male 0-4']), 2);
  assert.equal(more(r => r.visits.repeat['Male 0-4']), 1);
  assert.equal(more(r => r.inpatients.deaths), 1);
  assert.equal(more(r => r.inpatients.admittedCells['Male 0-4']), 1);
  assert.equal(more(r => r.causesOfDeath.find(d => d.code === 'X98')?.cells['Male 0-4']), 1);
  const fever = after.outpatientDiagnoses.find(d => d.code === 'X99');
  assert.ok(fever.cells['Male 0-4'] >= 1 && fever.suspected >= 1);
  assert.ok(after.inpatients.occupancy >= 0 && after.inpatients.occupancy <= 100);
});

test('reminders go out once, only to real mobile numbers', { skip: !process.env.SMS_STUB_PORT }, async t => {
  const received = [];
  const gateway = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; }).on('end', () => { received.push(JSON.parse(body)); res.end('{"acknowledge": "success"}'); });
  });
  await new Promise(r => gateway.listen(Number(process.env.SMS_STUB_PORT), '127.0.0.1', r));
  t.after(() => gateway.close());
  const phone = `09${String(Date.now()).slice(-8)}`;
  const good = await newVisit({ phone }), bad = await newVisit({ phone: '011 550 0000' });
  for (const p of [good, bad]) ok(await call('receptionist', 'POST', '/appointments', { patientId: p.patientId, patientName: 'Reminder "Test"', department: 'General Medicine', date: localDay(1), timeSlot: '09:00 AM', reason: 'Very private reason' }), 201);
  await Promise.all([1, 2].map(async () => ok(await call('receptionist', 'POST', '/reminders/run'))));
  const mine = received.filter(m => m.to === `+251${phone.slice(1)}`);
  assert.equal(mine.length, 1, 'two clicks send one message');
  assert.ok(mine[0].message.includes('09:00 AM') && mine[0].message.includes('ጠዋት 3:00'));
  assert.ok(!mine[0].message.includes('private') && !mine[0].message.includes('General Medicine'), 'no health details in a text');
  const list = ok(await call('receptionist', 'GET', '/reminders')).appointments;
  assert.ok(list.some(a => a.phone === phone && a.status === 'SENT'));
  assert.ok(list.some(a => a.phone === '011 550 0000' && a.status === 'FAILED' && a.error));
});

test('a patient gets the number by SMS once, and never a guessed blood group', { skip: !process.env.SMS_STUB_PORT }, async t => {
  const received = [];
  let accepts = false;
  const gateway = http.createServer((req, res) => {
    let body = '';
    req.on('data', d => { body += d; }).on('end', () => { received.push(JSON.parse(body)); res.end(JSON.stringify({ acknowledge: accepts ? 'success' : 'failure' })); });
  });
  await new Promise(r => gateway.listen(Number(process.env.SMS_STUB_PORT), '127.0.0.1', r));
  t.after(() => gateway.close());
  const phone = `09${String(Date.now()).slice(-8)}`;
  const register = extra => call('receptionist', 'POST', '/patients', { fullName: 'Abebe "Test" Kebede', dob: '1990-01-01', age: 36, gender: 'Male', phone, allergies: ['Penicillin'], chronicConditions: [], ...extra });
  const p = ok(await register(), 201);
  assert.equal(p.bloodGroup, 'Unknown');

  const before = ok(await call('receptionist', 'GET', `/patients/${p.patientId}/number`));
  assert.ok(before.ready && before.phoneOk && before.last === null);
  assert.ok(before.text.includes(p.patientId) && before.text.includes('Abebe') && !before.text.includes('Penicillin'), 'the name and number, nothing about health');

  const send = () => call('receptionist', 'POST', `/patients/${p.patientId}/number/sms`);
  const refused = await send();
  assert.equal(refused.status, 502, 'a gateway that answers 200 but refuses is a failure');
  accepts = true;
  const two = await Promise.all([send(), send()]);
  assert.deepEqual(two.map(r => r.status).sort(), [200, 409], 'two clicks send one message');
  assert.equal(received.length, 2);
  assert.equal(received[1].to, `+251${phone.slice(1)}`);
  assert.equal(received[1].message, before.text);
  assert.equal((await send()).status, 409, 'not again within a minute');
  assert.equal(ok(await call('receptionist', 'GET', `/patients/${p.patientId}/number`)).last.status, 'SENT');

  // With an open visit the waiting number comes along, in the message and on the slip.
  assert.equal(before.waiting, null);
  const v = ok(await call('receptionist', 'POST', '/visits', { patientId: p.patientId, visitType: 'Outpatient', department: 'General Medicine', reasonForVisit: 'Private reason' }), 201);
  const now = ok(await call('receptionist', 'GET', `/patients/${p.patientId}/number`));
  assert.deepEqual([now.waiting.token, now.waiting.department], [v.queueToken, 'General Medicine']);
  assert.ok(now.text.includes(p.patientId) && now.text.split(v.queueToken).length === 3 && !/Private|General Medicine/.test(now.text), 'in English and Amharic, nothing about health');
  assert.ok(now.text.length <= 201, 'not longer than three parts');

  const landline = ok(await register({ phone: '011 550 0000' }), 201);
  assert.equal(ok(await call('receptionist', 'GET', `/patients/${landline.patientId}/number`)).phoneOk, false);
  assert.equal((await call('receptionist', 'POST', `/patients/${landline.patientId}/number/sms`)).status, 400);
  assert.equal((await call('receptionist', 'POST', '/patients/MC-0000-000000/number/sms')).status, 404);
  for (const role of ['patient', 'lab']) assert.equal((await call(role, 'POST', `/patients/${p.patientId}/number/sms`)).status, 403);
  assert.equal(received.length, 2);
});

const catalogue = [...readFileSync(new URL('../../client/src/clinical/catalog.ts', import.meta.url), 'utf8').matchAll(/testName: '([^']+)', price/g)].map(m => m[1]);
const oneTest = async (testName, analytes, extra = {}) => {
  const v = await newVisit();
  const o = ok(await call('doctor', 'POST', '/laboratory/orders', { ...v, tests: [{ testName, price: 0 }] }), 201);
  const send = parts => call('lab', 'PUT', `/laboratory/orders/${o.orderId}/results`, { tests: [{ testName, analytes: Object.entries(parts).map(([name, value]) => {
    const part = analytesFor(testName).find(p => p.name === name);
    return { name, value, range: part?.choices ? 'made up' : part?.range, flag: 'made up' };
  }), ...extra }] });
  return { ...(await send(analytes)), send };
};
const only = r => ok(r).tests[0];

test('every test a doctor can order has a form that fits it', () => {
  assert.ok(catalogue.length > 30);
  for (const name of catalogue) {
    const parts = analytesFor(name);
    assert.ok(parts.length, `${name} is still free text`);
    for (const p of parts) {
      if (p.choices) {
        assert.equal(p.unit, '', `${name}: ${p.name} has a unit`);
        assert.equal(new Set(p.choices).size, p.choices.length);
        if (p.range) assert.ok((p.normal || [p.range]).every(c => p.choices.includes(c)), `${name}: ${p.name}`);
      } else if (!p.words && !p.when) assert.ok(readRange(p.range), `${name}: ${p.name} has no normal range`);
      if (p.when) assert.ok(parts.find(x => x.name === p.when.name).choices.includes(p.when.is), `${name}: ${p.name}`);
    }
  }
});

test('malaria: negative is expected, and positive asks for the species', async () => {
  const film = 'Blood Film for Malaria (Microscopy)';
  const no = only(await oneTest(film, { Result: 'Negative', Species: 'P. vivax' }));
  assert.deepEqual([no.flag, no.resultValue, no.analytes.length, no.analytes[0].range, no.unit], ['Negative', 'Negative', 1, 'Negative', ''], 'a species does not belong to a negative film');
  const yes = await oneTest(film, { Result: 'Positive' });
  assert.equal(yes.status, 400);
  assert.match(yes.data.message, /Species/);
  assert.equal((await yes.send({ Result: 'Positive', Species: 'P. something' })).status, 400);
  const done = only(await yes.send({ Result: 'Positive', Species: 'P. falciparum', 'Parasite density': '12,000' }));
  assert.equal(done.flag, 'Positive');
  assert.equal(done.resultValue, 'Positive, Species P. falciparum, Parasite density 12,000 per µL');
});

test('a blood group is one of eight, with no unit, range or reading', async () => {
  const bad = await oneTest('Blood Group & Rh Factor', { Result: 'C+' });
  assert.equal(bad.status, 400);
  assert.deepEqual(only(await bad.send({ Result: 'O-' })).analytes, [{ name: 'Result', value: 'O-', unit: '', range: '', flag: '' }]);
  assert.equal((await oneTest('Blood Group & Rh Factor', {}, { resultValue: 'O positive', flag: 'Normal' })).status, 400, 'free text is not accepted');
});

test('answers that are not expected are marked for the doctor', async () => {
  const cases = [
    ['HIV 1/2 Antibody Rapid Screen', { Result: 'Reactive' }, 'Reactive'], ['HIV 1/2 Antibody Rapid Screen', { Result: 'Non-reactive' }, 'Negative'],
    ['Sputum AFB for Tuberculosis', { Result: '1+' }, 'Positive'], ['Sputum AFB for Tuberculosis', { Result: 'No AFB seen' }, 'Normal'],
    ['Widal Agglutination Test (Typhoid)', { 'S. typhi O': '1:40', 'S. typhi H': '1:80' }, 'Normal'], ['Widal Agglutination Test (Typhoid)', { 'S. typhi O': '1:160', 'S. typhi H': '1:80' }, 'High'],
    ['Routine Urinalysis (Microscopy & Dipstick)', { Colour: 'Yellow', pH: '6', Nitrite: 'Positive', 'Epithelial cells': 'Many' }, 'Positive'],
    ['Routine Urinalysis (Microscopy & Dipstick)', { pH: '6', 'Epithelial cells': 'Many' }, 'Normal'],
    ['Urine Culture & Sensitivity', { Result: 'Growth', Organism: 'E. coli', 'Sensitive to': 'Nitrofurantoin' }, 'Abnormal'],
    ['Urine Pregnancy Test (hCG)', { Result: 'Positive' }, undefined]
  ];
  await Promise.all(cases.map(async ([name, parts, flag]) => assert.equal(only(await oneTest(name, parts)).flag || undefined, flag, `${name} ${JSON.stringify(parts)}`)));
  assert.equal((await oneTest('Routine Stool Examination (Ova & Parasites)', { Consistency: 'Loose' })).status, 400, 'the parasites are the point of this test');
});
