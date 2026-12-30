import assert from 'node:assert/strict';

const API = process.env.API_URL;
if (!API) throw new Error('Set API_URL to a throwaway test server. This test creates patients, bills and prescriptions.');

const tokens = {};
export const call = async (role, method, path, body) => {
  if (role && !tokens[role]) {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${role}@medcare.com`, password: 'password123' }) });
    tokens[role] = (await r.json()).token;
  }
  const res = await fetch(API + path, {
    method, headers: { 'Content-Type': 'application/json', ...(role ? { Authorization: `Bearer ${tokens[role]}` } : {}) }, body: body && JSON.stringify(body)
  });
  return { status: res.status, data: await res.json().catch(() => null) };
};
export const ok = (r, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.data)); return r.data; };
export const item = (medicineName, extra = {}) => ({ medicineName, dose: '1 tablet', doseAmount: 1, doseUnit: 'tablet', route: 'Oral', frequency: '3 times a day', frequencyCode: 'TID', durationDays: 5, quantity: 15, ...extra });

export const newVisit = async (patient = {}) => {
  const p = ok(await call('receptionist', 'POST', '/patients', { fullName: `Test ${Math.random().toString(36).slice(2, 8)}`, dob: '1990-01-01', age: 36, gender: 'Female', phone: '+251900000000', allergies: [], chronicConditions: [], ...patient }), 201);
  const v = ok(await call('receptionist', 'POST', '/visits', { patientId: p.patientId, visitType: 'Outpatient', department: 'General Medicine', reasonForVisit: 'Fever' }), 201);
  return { patientId: p.patientId, visitId: v.visitId };
};
