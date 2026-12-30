import { repos } from '../config/repo';

/**
 * Sends text messages through whichever gateway the hospital chooses. Nothing is sent until these are set:
 *
 *   SMS_PROVIDER  off (default), test (writes to the log, sends nothing) or http
 *   SMS_URL       the gateway address
 *   SMS_METHOD    POST (default) or GET
 *   SMS_HEADERS   JSON, for example {"Authorization":"Bearer YOUR_KEY"}
 *   SMS_BODY      JSON the gateway expects, with {{to}}, {{text}} and {{from}} where they belong
 *   SMS_SENDER    the approved sender name or short code
 *   SMS_OK_TEXT   words that are in the reply only when the message was accepted. Some gateways answer 200 for a refusal too
 *
 * With GET, put {{to}}, {{text}} and {{from}} in SMS_URL instead.
 */
type Send = (to: string, text: string) => Promise<void>;

const fill = (template: string, values: Record<string, string>, escape: (s: string) => string) =>
  template.replace(/\{\{(to|text|from)\}\}/g, (_, key) => escape(values[key]));

const viaHttp: Send = async (to, text) => {
  const values = { to, text, from: process.env.SMS_SENDER || '' };
  const method = (process.env.SMS_METHOD || 'POST').toUpperCase();
  const response = await fetch(fill(process.env.SMS_URL!, values, encodeURIComponent), {
    method,
    headers: { 'Content-Type': 'application/json', ...JSON.parse(process.env.SMS_HEADERS || '{}') },
    ...(method === 'GET' ? {} : { body: fill(process.env.SMS_BODY || '{"to":"{{to}}","message":"{{text}}","from":"{{from}}"}', values, s => JSON.stringify(s).slice(1, -1)) }),
    signal: AbortSignal.timeout(15000)
  });
  // The gateway's reply may repeat the key, so it is never shown or kept.
  if (!response.ok) throw new Error(`The SMS gateway answered ${response.status}.`);
  const expected = process.env.SMS_OK_TEXT?.replace(/\s/g, '');
  if (expected && !(await response.text()).replace(/\s/g, '').includes(expected)) throw new Error('The SMS gateway did not accept the message.');
};

const PROVIDERS: Record<string, { needs: string[]; send: Send }> = {
  test: { needs: [], send: async () => undefined },
  http: { needs: ['SMS_URL'], send: viaHttp }
};

export const smsStatus = () => {
  const provider = (process.env.SMS_PROVIDER || 'off').toLowerCase();
  const chosen = PROVIDERS[provider];
  const missing = provider === 'off' ? ['SMS_PROVIDER'] : chosen ? chosen.needs.filter(k => !process.env[k]) : [];
  return { provider, known: provider === 'off' || !!chosen, missing, ready: !!chosen && !missing.length };
};

/** +251 numbers. Accepts 09…, 07…, 9…, 251… and +251…. Returns null when it cannot be a mobile number. */
export const mobileNumber = (phone: string): string | null => {
  const digits = (phone || '').replace(/\D/g, '');
  const local = digits.startsWith('251') ? digits.slice(3) : digits.startsWith('0') ? digits.slice(1) : digits;
  return /^[79]\d{8}$/.test(local) ? `+251${local}` : null;
};

export const sendSms = async (message: { to: string; text: string; purpose: string; patientId?: string; appointmentId?: string }) => {
  const status = smsStatus();
  if (!status.ready) throw new Error('SMS is not set up.');
  const to = mobileNumber(message.to);
  const log = { ...message, to: to || message.to, provider: status.provider, createdAt: new Date() };
  try {
    if (!to) throw new Error('This is not an Ethiopian mobile number.');
    await PROVIDERS[status.provider].send(to, message.text);
    return await repos.smsMessages.create({ ...log, status: status.provider === 'test' ? 'TEST' : 'SENT' });
  } catch (err: any) {
    return await repos.smsMessages.create({ ...log, status: 'FAILED', error: err.name === 'TimeoutError' ? 'The SMS gateway did not answer.' : err.message });
  }
};
