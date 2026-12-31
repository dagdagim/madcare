"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSms = exports.mobileNumber = exports.smsStatus = exports.viaSmsHub = void 0;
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
/** SMSHub's own words can name the account, so only these known answers are shown. */
const SMSHUB_SAYS = {
    invalid_api_key: 'SMSHub refused the key of this hospital.', missing_authorization: 'SMSHub refused the key of this hospital.', ip_not_allowed: 'SMSHub does not accept messages from this server.',
    insufficient_credits: 'The SMSHub credit is used up.', daily_limit: 'The SMSHub limit for today is reached.', rate_limited: 'Too many messages at once. Try again in a minute.',
    account_not_verified: 'The SMSHub account is not verified yet.', kyc_not_approved: 'The SMSHub account is not approved yet.', account_suspended: 'The SMSHub account is suspended.',
    invalid_msisdn: 'SMSHub does not accept this phone number.', fake_number: 'SMSHub says this is not a real phone number.', message_rejected: 'SMSHub refused the text of the message.',
    carrier_rejected: 'The phone company refused the message.', network_unavailable: 'The phone network cannot be reached now.', provider_error: 'The phone company did not take the message. Try again.'
};
const viaSmsHub = (path) => async (to, text) => {
    const response = await fetch(`${process.env.SMSHUB_URL || 'https://api.smshub.et'}/api/${path}`, {
        method: 'POST', headers: { Authorization: `Bearer ${process.env.SMS_API_KEY.trim()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ msisdn: to, text }), signal: AbortSignal.timeout(15000)
    });
    const reply = await response.json().catch(() => null);
    if (response.ok && reply?.status === 'success')
        return;
    const type = typeof reply?.error_type === 'string' && /^[a-z_]{1,40}$/.test(reply.error_type) ? reply.error_type : '';
    throw new Error(SMSHUB_SAYS[type] || `SMSHub did not take the message (${type || response.status}).`);
};
exports.viaSmsHub = viaSmsHub;
const PROVIDERS = {
    test: { needs: [], test: true, send: async () => undefined },
    smshub: { needs: ['SMS_API_KEY'], send: (0, exports.viaSmsHub)('sms') },
    'smshub-test': { needs: ['SMS_API_KEY'], test: true, send: (0, exports.viaSmsHub)('test') },
    http: { needs: ['SMS_URL'], send: viaHttp }
};
const smsStatus = () => {
    const provider = (process.env.SMS_PROVIDER || 'off').toLowerCase();
    const chosen = PROVIDERS[provider];
    const missing = provider === 'off' ? ['SMS_PROVIDER'] : chosen ? chosen.needs.filter(k => !process.env[k]) : [];
    return { provider, known: provider === 'off' || !!chosen, missing, test: !!chosen?.test, ready: !!chosen && !missing.length };
};
exports.smsStatus = smsStatus;
/** +251 numbers. Accepts 09…, 07…, 9…, 251… and +251…. Returns null when it cannot be a mobile number. */
const mobileNumber = (phone) => {
    const digits = (phone || '').replace(/\D/g, '');
    const local = digits.startsWith('251') ? digits.slice(3) : digits.startsWith('0') ? digits.slice(1) : digits;
    return /^[79]\d{8}$/.test(local) ? `+251${local}` : null;
};
exports.mobileNumber = mobileNumber;
const sendSms = async (message, logAs) => {
    const status = (0, exports.smsStatus)();
    if (!status.ready)
        throw new Error('SMS is not set up.');
    const to = (0, exports.mobileNumber)(message.to);
    const log = { ...message, text: logAs ?? message.text, to: to || message.to, provider: status.provider, createdAt: new Date() };
    try {
        if (!to)
            throw new Error('This is not an Ethiopian mobile number.');
        await PROVIDERS[status.provider].send(to, message.text);
        return await repo_1.repos.smsMessages.create({ ...log, status: status.test ? 'TEST' : 'SENT' });
    }
    catch (err) {
        return await repo_1.repos.smsMessages.create({ ...log, status: 'FAILED', error: err.name === 'TimeoutError' ? 'The SMS gateway did not answer.' : err.message });
    }
};
exports.sendSms = sendSms;
