import bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';

/** Every demo account has this one, and it can be read in the code, so it never opens a live server. */
export const DEMO_PASSWORD = 'password123';
const COMMON = ['password', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'qwerty', 'qwertyuiop', 'abcdefgh', 'abcd', 'admin', 'administrator', 'welcome', 'iloveyou', 'letmein', 'medicare', 'medcare', 'hospital', 'ethiopia', 'addisababa', 'changeme'];

/** What is wrong with a new password, or nothing. */
export const passwordProblem = (password: unknown, user: { name?: string; email?: string } = {}): string | undefined => {
  const text = typeof password === 'string' ? password : '';
  if (text.length < 8) return 'Use at least 8 characters.';
  if (Buffer.byteLength(text) > 72) return 'This password is too long. Use a shorter one.'; // bcrypt reads no further.
  const plain = text.toLowerCase();
  const word = plain.replace(/[\d\s!._#*-]+$/, '').replace(/\s/g, ''); // "Hospital2026!" is still "hospital".
  const own = [...(user.name || '').split(/\s+/), (user.email || '').split('@')[0]].map(x => x.toLowerCase()).filter(x => x.length > 2);
  if (/^\d+$/.test(plain) || new Set(plain).size < 4 || COMMON.includes(word) || own.includes(word)) return 'This password is easy to guess. Try three or four words that only you would put together.';
  return undefined;
};

export const hashPassword = (password: string) => bcrypt.hash(password, 10);
// Compared when the email is unknown, so the answer takes as long and does not show which emails have an account.
const NOBODY = bcrypt.hashSync('nobody', 10);
export const passwordFits = async (password: unknown, hash?: string) => (await bcrypt.compare(String(password || ''), hash || NOBODY)) && !!hash;

/** Easy to read out and to type once: "kofa-meru-4821-tibe". */
export const temporaryPassword = () => {
  const pick = (from: string) => from[randomInt(from.length)];
  const word = () => pick('bdfgkmnrst') + pick('aeiu') + pick('bdfgkmnrst') + pick('aeiu');
  return [word(), word(), String(randomInt(1000, 10000)), word()].join('-');
};
