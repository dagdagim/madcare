// Who can sign in, and what ends a sign-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { call, ok } from './helpers.mjs';
import { passwordProblem, temporaryPassword } from '../dist/services/passwords.js';
import { countTry, forgetTries } from '../dist/services/signInLimit.js';

const API = process.env.API_URL;
const as = async (token, method, path, body) => {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const signIn = (email, password) => as('', 'POST', '/auth/login', { email, password });
let n = 0;
const person = async (role = 'nurse') => ok(await call('admin', 'POST', '/admin/users', { name: 'Test Person', email: `t${Date.now()}${n++}@example.com`, role }), 201);
const GOOD = 'green ladder sings 7';

test('a new password must not be easy to guess', () => {
  for (const bad of ['short1', 'password123', 'Password2026!', '1234567890', 'aaaaaaaaaa', 'Hospital 2026', 'almaz1234', 'a'.repeat(80), undefined, {}]) assert.ok(passwordProblem(bad, { name: 'Almaz Bekele', email: 'ab@x.com' }), String(bad));
  for (const good of [GOOD, 'ቡና እና ዳቦ ጠዋት', temporaryPassword()]) assert.equal(passwordProblem(good, { name: 'Almaz Bekele' }), undefined, good);
});

test('guessing is stopped for one place, then for all places, and ends by itself', () => {
  const t = 1e12;
  for (let i = 0; i < 5; i++) assert.equal(countTry('a@x', '1', t), 0);
  assert.equal(countTry('a@x', '1', t), 15);
  assert.equal(countTry('a@x', '2', t), 0, 'the owner can still sign in from another place');
  assert.equal(countTry('a@x', '1', t + 15 * 60000 + 1), 0);
  for (let i = 0; i < 50; i++) countTry('b@x', `ip${i}`, t);
  assert.ok(countTry('b@x', 'another', t) > 0);
  forgetTries('b@x');
  assert.equal(countTry('b@x', 'another', t), 0);
});

test('new staff choose their own password before anything opens', async () => {
  const { user, temporaryPassword: first } = await person();
  assert.equal(user.passwordHash ?? user.signInVersion, undefined);
  const { token, user: me } = ok(await signIn(user.email.toUpperCase(), first));
  assert.equal(me.mustChangePassword, true);
  assert.equal(me.passwordHash, undefined);
  assert.equal((await as(token, 'GET', '/patients')).status, 403);
  assert.equal(ok(await as(token, 'GET', '/auth/me')).mustChangePassword, true);

  const change = (currentPassword, newPassword) => as(token, 'POST', '/auth/password', { currentPassword, newPassword });
  assert.equal((await change('wrong', GOOD)).status, 400);
  assert.equal((await change(first, first)).status, 400);
  assert.equal((await change(first, 'password123')).status, 400);
  const changed = ok(await change(first, GOOD));
  assert.equal(changed.user.mustChangePassword, false);
  ok(await as(changed.token, 'GET', '/patients'));
  assert.equal((await as(token, 'GET', '/auth/me')).status, 401, 'the old sign-in has ended');
  assert.equal((await signIn(user.email, first)).status, 401);
});

test('closing an account and a reset end the sign-in at once', async () => {
  const { user, temporaryPassword: first } = await person();
  let token = ok(await as(ok(await signIn(user.email, first)).token, 'POST', '/auth/password', { currentPassword: first, newPassword: GOOD })).token;
  const reset = ok(await call('admin', 'POST', `/admin/users/${user._id}/reset-password`));
  assert.equal((await as(token, 'GET', '/patients')).status, 401);
  assert.equal((await signIn(user.email, GOOD)).status, 401);
  token = ok(await signIn(user.email, reset.temporaryPassword)).token;

  assert.ok(ok(await call('admin', 'POST', `/admin/users/${user._id}/close`)).user.closedAt);
  assert.equal((await as(token, 'GET', '/auth/me')).status, 401);
  assert.equal((await signIn(user.email, reset.temporaryPassword)).status, 403);
  assert.equal((await signIn(user.email, 'wrong')).status, 401, 'a stranger does not learn that the account is closed');
  assert.equal((await call('admin', 'POST', `/admin/users/${user._id}/reset-password`)).status, 409);
  const again = ok(await call('admin', 'POST', `/admin/users/${user._id}/reopen`));
  assert.equal(again.user.closedAt, undefined);
  ok(await signIn(user.email, again.temporaryPassword));
  const log = JSON.stringify(ok(await call('admin', 'GET', '/admin/audit-logs')));
  for (const secret of [first, GOOD, reset.temporaryPassword, again.temporaryPassword]) assert.ok(!log.includes(secret), 'a password is in the audit log');
});

test('five wrong passwords stop the sixth try, and a reset opens it again', async () => {
  const { user, temporaryPassword: first } = await person();
  const all = await Promise.all(Array.from({ length: 8 }, () => signIn(user.email, 'wrong')));
  assert.deepEqual(all.map(r => r.status).sort(), [401, 401, 401, 401, 401, 429, 429, 429]);
  assert.equal((await signIn(user.email, first)).status, 429);
  ok(await signIn(user.email, ok(await call('admin', 'POST', `/admin/users/${user._id}/reset-password`)).temporaryPassword));
});

test('only the main administrator manages administrators, and nobody closes their own account', async () => {
  const { user, temporaryPassword: first } = await person('admin');
  const { token } = ok(await as(ok(await signIn(user.email, first)).token, 'POST', '/auth/password', { currentPassword: first, newPassword: GOOD }));
  const staff = ok(await as(token, 'GET', '/admin/users'));
  assert.ok(staff.every(u => !('passwordHash' in u) && !('signInVersion' in u)));
  const main = staff.find(u => u.role === 'super_admin');
  for (const what of ['close', 'reset-password', 'reopen']) {
    assert.equal((await as(token, 'POST', `/admin/users/${main._id}/${what}`)).status, 403);
    assert.equal((await as(token, 'POST', `/admin/users/${user._id}/${what}`)).status, 400);
    assert.equal((await call('nurse', 'POST', `/admin/users/${user._id}/${what}`)).status, 403);
  }
  assert.equal((await as(token, 'POST', '/admin/users', { name: 'X Y', email: 'xy@example.com', role: 'super_admin' })).status, 403);
  assert.equal((await as(token, 'POST', '/admin/users', { name: 'X Y', email: 'xy@example.com', role: 'king' })).status, 400);
  assert.equal((await as(token, 'POST', '/admin/users', { name: 'X Y', email: user.email, role: 'nurse' })).status, 400);
});
