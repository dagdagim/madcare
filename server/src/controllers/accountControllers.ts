import { Response } from 'express';
import { AuthRequest, generateToken } from '../middleware/auth';
import { isLive } from '../config/live';
import { plus, repos } from '../config/repo';
import { DEMO_PASSWORD, hashPassword, passwordFits, passwordProblem, temporaryPassword } from '../services/passwords';
import { countTry, forgetTries } from '../services/signInLimit';
import { dropSockets } from '../sockets/socketHandler';
import { recordAudit } from './apiControllers';

const ROLES = ['doctor', 'nurse', 'receptionist', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'accountant', 'admin', 'super_admin'];
const ADMINS = ['admin', 'super_admin'];

const forScreen = ({ passwordHash, signInVersion, ...user }: any) => ({ ...user, id: user._id });
const clean = (email: unknown) => String(email || '').slice(0, 200).toLowerCase().trim();
const failed = (res: Response, error: any) => {
  console.error('[Accounts]', error.message);
  return res.status(500).json({ message: 'This could not be done. Try again.' });
};
const tooMany = (res: Response, minutes: number) =>
  res.status(429).json({ message: `Too many wrong passwords. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, or ask the administrator for a new password.` });

export const login = async (req: AuthRequest, res: Response) => {
  try {
    const email = clean(req.body?.email), ip = req.ip || '';
    const wait = countTry(email, ip);
    if (wait) return tooMany(res, wait);

    const user = await repos.users.findOne({ email });
    if (!(await passwordFits(req.body?.password, user?.passwordHash))) return res.status(401).json({ message: 'The email or password is not right.' });
    forgetTries(email, ip);
    if (user.closedAt) return res.status(403).json({ message: 'This account is closed. Ask the administrator.' });
    if (isLive() && req.body.password === DEMO_PASSWORD) return res.status(403).json({ message: 'This account still has the public demo password, so it can not be used. Ask the administrator for a new password.' });

    await recordAudit({ ip, user: { ...user, id: user._id } } as any, 'USER_LOGIN', `User ${user.name} signed in successfully as ${user.role}`);
    return res.json({ token: generateToken(user), user: forScreen(user) });
  } catch (error: any) {
    return failed(res, error);
  }
};

export const getCurrentUser = async (req: AuthRequest, res: Response) => {
  try {
    return res.json(forScreen(await repos.users.findOne({ _id: req.user!.id })));
  } catch (error: any) {
    return failed(res, error);
  }
};

/** Gives an account a new password and ends every sign-in it had, on every computer. */
const setPassword = async (user: any, password: string, changes: object) => {
  const passwordHash = await hashPassword(password);
  const saved = await repos.users.updateOne({ _id: user._id, signInVersion: user.signInVersion }, { passwordHash, signInVersion: plus(1), ...changes });
  if (saved) dropSockets(user._id);
  return saved;
};

export const changePassword = async (req: AuthRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const user = await repos.users.findOne({ _id: req.user!.id });
    const ip = req.ip || '';
    const wait = countTry(user.email, ip);
    if (wait) return tooMany(res, wait);
    if (!(await passwordFits(currentPassword, user.passwordHash))) return res.status(400).json({ message: 'The present password is not right.' });
    forgetTries(user.email, ip);
    if (newPassword === currentPassword) return res.status(400).json({ message: 'Choose a password that is different from the present one.' });
    const problem = passwordProblem(newPassword, user);
    if (problem) return res.status(400).json({ message: problem });

    const saved = await setPassword(user, newPassword, { mustChangePassword: false });
    if (!saved) return res.status(409).json({ message: 'The password was changed somewhere else a moment ago. Sign in again.' });
    await recordAudit(req, 'CHANGE_PASSWORD', `${user.name} chose a new password`);
    return res.json({ token: generateToken(saved), user: forScreen(saved) });
  } catch (error: any) {
    return failed(res, error);
  }
};

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    return res.json((await repos.users.find({}, { by: 'createdAt' })).map(forScreen));
  } catch (error: any) {
    return failed(res, error);
  }
};

/** Only the main administrator decides about administrators. Otherwise any administrator could take over the main account. */
const mayManage = (req: AuthRequest, role: string) => req.user!.role === 'super_admin' || !ADMINS.includes(role);
const NOT_YOURS = 'Only the main administrator can do this for an administrator.';

export const createUser = async (req: AuthRequest, res: Response) => {
  try {
    const { role, department, phone } = req.body || {};
    const name = String(req.body?.name || '').trim(), email = clean(req.body?.email);
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Enter a name and an email address.' });
    if (!ROLES.includes(role)) return res.status(400).json({ message: 'Choose a role from the list.' });
    if (!mayManage(req, role)) return res.status(403).json({ message: NOT_YOURS });
    if (await repos.users.findOne({ email })) return res.status(400).json({ message: 'There is already an account with this email.' });

    const password = temporaryPassword();
    const user = await repos.users.create({ name, email, passwordHash: await hashPassword(password), role, department, phone, mustChangePassword: true });
    await recordAudit(req, 'CREATE_USER', `Created staff account for ${name} (${role})`);
    return res.status(201).json({ user: forScreen(user), temporaryPassword: password });
  } catch (error: any) {
    if (error.code === 'DUPLICATE') return res.status(400).json({ message: 'There is already an account with this email.' });
    return failed(res, error);
  }
};

/** The account in the address, if this administrator may change it. Answers by itself if not. */
const target = async (req: AuthRequest, res: Response) => {
  if (req.params.id === req.user!.id) return void res.status(400).json({ message: 'This is your own account. Use "Change password" in the menu, or ask another administrator.' });
  const user = await repos.users.findOne({ _id: req.params.id });
  if (!user) return void res.status(404).json({ message: 'This account was not found.' });
  if (!mayManage(req, user.role)) return void res.status(403).json({ message: NOT_YOURS });
  return user;
};
const CHANGED = 'Someone else changed this account a moment ago. Look again before you go on.';

const giveTemporary = (action: string, words: string, reopen: boolean) => async (req: AuthRequest, res: Response) => {
  try {
    const user = await target(req, res);
    if (!user) return;
    if (!!user.closedAt !== reopen) return res.status(409).json({ message: reopen ? 'This account is already open.' : 'This account is closed. Open it again first.' });
    const password = temporaryPassword();
    const saved = await setPassword(user, password, { mustChangePassword: true, ...(reopen ? { closedAt: null } : {}) });
    if (!saved) return res.status(409).json({ message: CHANGED });
    forgetTries(user.email);
    await recordAudit(req, action, `${words} ${user.name} (${user.role})`);
    return res.json({ user: forScreen(saved), temporaryPassword: password });
  } catch (error: any) {
    return failed(res, error);
  }
};
export const resetPassword = giveTemporary('RESET_PASSWORD', 'Gave a temporary password to', false);
export const reopenUser = giveTemporary('REOPEN_USER', 'Opened the account again for', true);

/** The person can not sign in any more. Everything they wrote stays in the records under their name. */
export const closeUser = async (req: AuthRequest, res: Response) => {
  try {
    const user = await target(req, res);
    if (!user) return;
    if (user.closedAt) return res.status(409).json({ message: 'This account is already closed.' });
    const saved = await repos.users.updateOne({ _id: user._id, closedAt: null }, { closedAt: new Date(), signInVersion: plus(1) });
    if (!saved) return res.status(409).json({ message: CHANGED });
    dropSockets(user._id);
    await recordAudit(req, 'CLOSE_USER', `Closed the account of ${user.name} (${user.role})`);
    return res.json({ user: forScreen(saved) });
  } catch (error: any) {
    return failed(res, error);
  }
};
