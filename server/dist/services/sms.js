"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSms = exports.mobileNumber = exports.smsStatus = void 0;
const repo_1 = require("../config/repo");
const fill = (template, values, escape) => template.replace(/\{\{(to|text|from)\}\}/g, (_, key) => escape(values[key]));
const viaHttp = async (to, text) => {
    const values = { to, text, from: process.env.SMS_SENDER || '' };
    const method = (process.env.SMS_METHOD || 'POST').toUpperCase();
    const response = await fetch(fill(process.env.SMS_URL, values, encodeURIComponent), {
        method,
        headers: { 'Content-Type': 'application/json', ...JSON.parse(process.env.SMS_HEADERS || '{}') },
        ...(method === 'GET' ? {} : { body: fill(process.env.SMS_BODY || '{"to":"{{to}}","message":"{{text}}","from":"{{from}}"}', values, s => JSON.stringify(s).slice(1, -1)) }),
        signal: AbortSignal.timeout(15000)
    });
    // The gateway's reply may repeat the key, so it is never shown or kept.
    if (!response.ok)
        throw new Error(`The SMS gateway answered ${response.status}.`);
    const expected = process.env.SMS_OK_TEXT?.replace(/\s/g, '');
    if (expected && !(await response.text()).replace(/\s/g, '').includes(expected))
        throw new Error('The SMS gateway did not accept the message.');
};
const PROVIDERS = {
    test: { needs: [], send: async () => undefined },
    http: { needs: ['SMS_URL'], send: viaHttp }
};
const smsStatus = () => {
    const provider = (process.env.SMS_PROVIDER || 'off').toLowerCase();
    const chosen = PROVIDERS[provider];
    const missing = provider === 'off' ? ['SMS_PROVIDER'] : chosen ? chosen.needs.filter(k => !process.env[k]) : [];
    return { provider, known: provider === 'off' || !!chosen, missing, ready: !!chosen && !missing.length };
};
exports.smsStatus = smsStatus;
/** +251 numbers. Accepts 09…, 07…, 9…, 251… and +251…. Returns null when it cannot be a mobile number. */
const mobileNumber = (phone) => {
    const digits = (phone || '').replace(/\D/g, '');
    const local = digits.startsWith('251') ? digits.slice(3) : digits.startsWith('0') ? digits.slice(1) : digits;
    return /^[79]\d{8}$/.test(local) ? `+251${local}` : null;
};
exports.mobileNumber = mobileNumber;
const sendSms = async (message) => {
    const status = (0, exports.smsStatus)();
    if (!status.ready)
        throw new Error('SMS is not set up.');
    const to = (0, exports.mobileNumber)(message.to);
    const log = { ...message, to: to || message.to, provider: status.provider, createdAt: new Date() };
    try {
        if (!to)
            throw new Error('This is not an Ethiopian mobile number.');
        await PROVIDERS[status.provider].send(to, message.text);
        return await repo_1.repos.smsMessages.create({ ...log, status: status.provider === 'test' ? 'TEST' : 'SENT' });
    }
    catch (err) {
        return await repo_1.repos.smsMessages.create({ ...log, status: 'FAILED', error: err.name === 'TimeoutError' ? 'The SMS gateway did not answer.' : err.message });
    }
};
exports.sendSms = sendSms;
