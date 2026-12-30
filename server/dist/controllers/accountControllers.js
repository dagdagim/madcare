"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeUser = exports.reopenUser = exports.resetPassword = exports.createUser = exports.getUsers = exports.changePassword = exports.getCurrentUser = exports.login = void 0;
const auth_1 = require("../middleware/auth");
const live_1 = require("../config/live");
const repo_1 = require("../config/repo");
const passwords_1 = require("../services/passwords");
const signInLimit_1 = require("../services/signInLimit");
const socketHandler_1 = require("../sockets/socketHandler");
const apiControllers_1 = require("./apiControllers");
const ROLES = ['doctor', 'nurse', 'receptionist', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'accountant', 'admin', 'super_admin'];
const ADMINS = ['admin', 'super_admin'];
const forScreen = ({ passwordHash, signInVersion, ...user }) => ({ ...user, id: user._id });
const clean = (email) => String(email || '').slice(0, 200).toLowerCase().trim();
const failed = (res, error) => {
    console.error('[Accounts]', error.message);
    return res.status(500).json({ message: 'This could not be done. Try again.' });
};
const tooMany = (res, minutes) => res.status(429).json({ message: `Too many wrong passwords. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, or ask the administrator for a new password.` });
const login = async (req, res) => {
    try {
        const email = clean(req.body?.email), ip = req.ip || '';
        const wait = (0, signInLimit_1.countTry)(email, ip);
        if (wait)
            return tooMany(res, wait);
        const user = await repo_1.repos.users.findOne({ email });
        if (!(await (0, passwords_1.passwordFits)(req.body?.password, user?.passwordHash)))
            return res.status(401).json({ message: 'The email or password is not right.' });
        (0, signInLimit_1.forgetTries)(email, ip);
        if (user.closedAt)
            return res.status(403).json({ message: 'This account is closed. Ask the administrator.' });
        if ((0, live_1.isLive)() && req.body.password === passwords_1.DEMO_PASSWORD)
            return res.status(403).json({ message: 'This account still has the public demo password, so it can not be used. Ask the administrator for a new password.' });
        await (0, apiControllers_1.recordAudit)({ ip, user: { ...user, id: user._id } }, 'USER_LOGIN', `User ${user.name} signed in successfully as ${user.role}`);
        return res.json({ token: (0, auth_1.generateToken)(user), user: forScreen(user) });
    }
    catch (error) {
        return failed(res, error);
    }
};
exports.login = login;
const getCurrentUser = async (req, res) => {
    try {
        return res.json(forScreen(await repo_1.repos.users.findOne({ _id: req.user.id })));
    }
    catch (error) {
        return failed(res, error);
    }
};
exports.getCurrentUser = getCurrentUser;
/** Gives an account a new password and ends every sign-in it had, on every computer. */
const setPassword = async (user, password, changes) => {
    const passwordHash = await (0, passwords_1.hashPassword)(password);
    const saved = await repo_1.repos.users.updateOne({ _id: user._id, signInVersion: user.signInVersion }, { passwordHash, signInVersion: (0, repo_1.plus)(1), ...changes });
    if (saved)
        (0, socketHandler_1.dropSockets)(user._id);
    return saved;
};
const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body || {};
        const user = await repo_1.repos.users.findOne({ _id: req.user.id });
        const ip = req.ip || '';
        const wait = (0, signInLimit_1.countTry)(user.email, ip);
        if (wait)
            return tooMany(res, wait);
        if (!(await (0, passwords_1.passwordFits)(currentPassword, user.passwordHash)))
            return res.status(400).json({ message: 'The present password is not right.' });
        (0, signInLimit_1.forgetTries)(user.email, ip);
        if (newPassword === currentPassword)
            return res.status(400).json({ message: 'Choose a password that is different from the present one.' });
        const problem = (0, passwords_1.passwordProblem)(newPassword, user);
        if (problem)
            return res.status(400).json({ message: problem });
        const saved = await setPassword(user, newPassword, { mustChangePassword: false });
        if (!saved)
            return res.status(409).json({ message: 'The password was changed somewhere else a moment ago. Sign in again.' });
        await (0, apiControllers_1.recordAudit)(req, 'CHANGE_PASSWORD', `${user.name} chose a new password`);
        return res.json({ token: (0, auth_1.generateToken)(saved), user: forScreen(saved) });
    }
    catch (error) {
        return failed(res, error);
    }
};
exports.changePassword = changePassword;
const getUsers = async (req, res) => {
    try {
        return res.json((await repo_1.repos.users.find({}, { by: 'createdAt' })).map(forScreen));
    }
    catch (error) {
        return failed(res, error);
    }
};
exports.getUsers = getUsers;
/** Only the main administrator decides about administrators. Otherwise any administrator could take over the main account. */
const mayManage = (req, role) => req.user.role === 'super_admin' || !ADMINS.includes(role);
const NOT_YOURS = 'Only the main administrator can do this for an administrator.';
const createUser = async (req, res) => {
    try {
        const { role, department, phone } = req.body || {};
        const name = String(req.body?.name || '').trim(), email = clean(req.body?.email);
        if (!name || !/^\S+@\S+\.\S+$/.test(email))
            return res.status(400).json({ message: 'Enter a name and an email address.' });
        if (!ROLES.includes(role))
            return res.status(400).json({ message: 'Choose a role from the list.' });
        if (!mayManage(req, role))
            return res.status(403).json({ message: NOT_YOURS });
        if (await repo_1.repos.users.findOne({ email }))
            return res.status(400).json({ message: 'There is already an account with this email.' });
        const password = (0, passwords_1.temporaryPassword)();
        const user = await repo_1.repos.users.create({ name, email, passwordHash: await (0, passwords_1.hashPassword)(password), role, department, phone, mustChangePassword: true });
        await (0, apiControllers_1.recordAudit)(req, 'CREATE_USER', `Created staff account for ${name} (${role})`);
        return res.status(201).json({ user: forScreen(user), temporaryPassword: password });
    }
    catch (error) {
        if (error.code === 'DUPLICATE')
            return res.status(400).json({ message: 'There is already an account with this email.' });
        return failed(res, error);
    }
};
exports.createUser = createUser;
/** The account in the address, if this administrator may change it. Answers by itself if not. */
const target = async (req, res) => {
    if (req.params.id === req.user.id)
        return void res.status(400).json({ message: 'This is your own account. Use "Change password" in the menu, or ask another administrator.' });
    const user = await repo_1.repos.users.findOne({ _id: req.params.id });
    if (!user)
        return void res.status(404).json({ message: 'This account was not found.' });
    if (!mayManage(req, user.role))
        return void res.status(403).json({ message: NOT_YOURS });
    return user;
};
const CHANGED = 'Someone else changed this account a moment ago. Look again before you go on.';
const giveTemporary = (action, words, reopen) => async (req, res) => {
    try {
        const user = await target(req, res);
        if (!user)
            return;
        if (!!user.closedAt !== reopen)
            return res.status(409).json({ message: reopen ? 'This account is already open.' : 'This account is closed. Open it again first.' });
        const password = (0, passwords_1.temporaryPassword)();
        const saved = await setPassword(user, password, { mustChangePassword: true, ...(reopen ? { closedAt: null } : {}) });
        if (!saved)
            return res.status(409).json({ message: CHANGED });
        (0, signInLimit_1.forgetTries)(user.email);
        await (0, apiControllers_1.recordAudit)(req, action, `${words} ${user.name} (${user.role})`);
        return res.json({ user: forScreen(saved), temporaryPassword: password });
    }
    catch (error) {
        return failed(res, error);
    }
};
exports.resetPassword = giveTemporary('RESET_PASSWORD', 'Gave a temporary password to', false);
exports.reopenUser = giveTemporary('REOPEN_USER', 'Opened the account again for', true);
/** The person can not sign in any more. Everything they wrote stays in the records under their name. */
const closeUser = async (req, res) => {
    try {
        const user = await target(req, res);
        if (!user)
            return;
        if (user.closedAt)
            return res.status(409).json({ message: 'This account is already closed.' });
        const saved = await repo_1.repos.users.updateOne({ _id: user._id, closedAt: null }, { closedAt: new Date(), signInVersion: (0, repo_1.plus)(1) });
        if (!saved)
            return res.status(409).json({ message: CHANGED });
        (0, socketHandler_1.dropSockets)(user._id);
        await (0, apiControllers_1.recordAudit)(req, 'CLOSE_USER', `Closed the account of ${user.name} (${user.role})`);
        return res.json({ user: forScreen(saved) });
    }
    catch (error) {
        return failed(res, error);
    }
};
exports.closeUser = closeUser;
