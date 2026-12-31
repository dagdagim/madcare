import { repos } from '../config/repo';
import { isLive } from '../config/live';

/**
 * Payments on Chapa's page (https://developer.chapa.co). Only CHAPA_SECRET_KEY is needed, and it stays on this server.
 * A payment counts only when Chapa itself confirms it here. A message that says "paid" is never believed.
 */
const url = () => process.env.CHAPA_URL || 'https://api.chapa.co/v1';
const key = () => (process.env.CHAPA_SECRET_KEY || '').trim();

/**
 * `ready` is for bills: a test key never pays a real one. `booking` is for the online booking fee, which may be tried on the live
 * system with a test key (`trial`). A trial is marked as one everywhere and brings no money onto a bill.
 */
export const chapaStatus = () => {
  const test = /^CHASECK_TEST/i.test(key());
  const trial = test && isLive();
  const problem = !key() ? 'Chapa is not set up yet.'
    : trial ? 'Chapa has a test key, which cannot pay real bills.'
    : !test && !isLive() ? 'Chapa has a live key, which does not work on a practice system.'
    : undefined;
  return { ready: !problem, booking: !problem || trial, test, trial, problem };
};

export class ChapaError extends Error {}

const ask = async (method: string, path: string, body?: object) => {
  const { booking, problem } = chapaStatus();
  if (!booking) throw new ChapaError(problem);
  let response: globalThis.Response;
  let reply: any;
  try {
    response = await fetch(url() + path, {
      method, headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000)
    });
    reply = await response.json().catch(() => null);
  } catch {
    throw new ChapaError('Chapa did not answer. Try again.');
  }
  if (response.status === 401) throw new ChapaError('Chapa refused the key of this hospital.');
  if (response.status === 429 || response.status >= 500) throw new ChapaError('Chapa cannot answer now. Try again.');
  return { ok: response.ok, reply };
};

/** Where Chapa sends the patient after paying. Only the hospital's own website, whatever the request says. */
export const backToWebsite = (origin: string | undefined, txRef: string) => {
  const site = isLive() ? process.env.WEBSITE_URL || 'https://madcare-1.onrender.com' : /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || '') ? origin! : 'http://localhost:3000';
  return `${site.replace(/\/$/, '')}/?booking=${encodeURIComponent(txRef)}`;
};

/** Chapa learns the bill number and the amount. Names and services are health details, so they are not sent. */
export const openCheckout = async (payment: { txRef: string; invoiceId: string; amount: number; returnUrl?: string }): Promise<string> => {
  const server = process.env.SERVER_URL || process.env.RENDER_EXTERNAL_URL;
  const { ok, reply } = await ask('POST', '/transaction/initialize', {
    amount: String(payment.amount), currency: 'ETB', tx_ref: payment.txRef,
    ...(server ? { callback_url: `${server.replace(/\/$/, '')}/api/public/chapa` } : {}),
    ...(payment.returnUrl ? { return_url: payment.returnUrl } : {}),
    customization: { title: 'Hospital bill', description: `Bill ${payment.invoiceId}` }
  });
  const link = reply?.data?.checkout_url;
  if (!ok || typeof link !== 'string' || !(isLive() ? /^https:\/\// : /^https?:\/\//).test(link)) {
    console.error('[Chapa] A payment was not started:', JSON.stringify(reply?.message ?? null).slice(0, 300));
    throw new ChapaError(`Chapa did not start the payment.${typeof reply?.message === 'string' ? ` It says: ${reply.message.slice(0, 150)}` : ''}`);
  }
  return link;
};

/** What Chapa knows about a payment. An unpaid one is answered with "not found". */
export const lookUp = async (txRef: string) => {
  const { ok, reply } = await ask('GET', `/transaction/verify/${encodeURIComponent(txRef)}`);
  const data = reply?.data;
  if (!ok || !data || data.tx_ref !== txRef) return { state: 'WAITING' as const };
  if (data.status !== 'success') return { state: data.status === 'failed' ? 'FAILED' as const : 'WAITING' as const };
  return { state: 'PAID' as const, amount: Number(data.amount), currency: String(data.currency), reference: data.reference ? String(data.reference) : undefined };
};

/**
 * Closes the open link of a bill. PAID means the patient was faster and the money must be recorded instead.
 * UNKNOWN means Chapa did not answer: the link stays on the list, so a late payment is still found.
 */
export const closeChapaLink = async (invoiceId: string): Promise<'NONE' | 'CLOSED' | 'PAID' | 'UNKNOWN'> => {
  const open = await repos.chapaPayments.findOne({ invoiceId, status: 'PENDING' });
  if (!open) return 'NONE';
  try {
    if (open.checkoutUrl) {
      if ((await lookUp(open.txRef)).state === 'PAID') return 'PAID';
      await ask('PUT', `/transaction/cancel/${encodeURIComponent(open.txRef)}`);
      // Paid while it was being closed.
      if ((await lookUp(open.txRef)).state === 'PAID') return 'PAID';
    }
    await repos.chapaPayments.updateOne({ txRef: open.txRef, status: 'PENDING' }, { status: 'CANCELLED' });
    return 'CLOSED';
  } catch (err) {
    if (err instanceof ChapaError) return 'UNKNOWN';
    throw err;
  }
};
