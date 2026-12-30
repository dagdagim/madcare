import { IAnalyteReference } from '../types';

// The server sets the flag that is saved. This copy only shows it while the lab types.
// Keep it in step with server/src/services/labReference.ts.
const NUMBER = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const toNumber = (s: string) => Number(s.replace(/,/g, ''));

export const readNumber = (value: string): number | null => {
  const m = value.trim().match(new RegExp(`^${NUMBER}\\s*(?:[%a-zµμ×/].*)?$`, 'i'));
  return m ? toNumber(m[1]) : null;
};

export const readRange = (range: string): { low?: number; high?: number } | null => {
  const between = range.match(new RegExp(`${NUMBER}\\s*(?:-|–|to)\\s*${NUMBER}`, 'i'));
  if (between) return { low: toNumber(between[1]), high: toNumber(between[2]) };
  const under = range.match(new RegExp(`(?:<|≤|up to|below)\\s*=?\\s*${NUMBER}`, 'i'));
  if (under) return { high: toNumber(under[1]) };
  const over = range.match(new RegExp(`(?:>|≥|above)\\s*=?\\s*${NUMBER}`, 'i'));
  return over ? { low: toNumber(over[1]) } : null;
};

export const flagFor = (value: string, range: string, limits: Pick<IAnalyteReference, 'criticalBelow' | 'criticalAbove'> = {}): string => {
  const n = readNumber(value);
  if (n === null) return '';
  if (limits.criticalBelow !== undefined && n < limits.criticalBelow) return 'Critical low';
  if (limits.criticalAbove !== undefined && n > limits.criticalAbove) return 'Critical high';
  const r = readRange(range);
  if (!r) return '';
  if (r.low !== undefined && n < r.low) return 'Low';
  if (r.high !== undefined && n > r.high) return 'High';
  return 'Normal';
};

/** Only the parts that fit the answers so far. */
export const askedFor = <T extends Pick<IAnalyteReference, 'name' | 'when'>>(parts: T[], answer: (name: string) => string) => parts.filter(p => !p.when || answer(p.when.name) === p.when.is);

export const readingFor = (value: string, range: string, part: Partial<IAnalyteReference> = {}): string => {
  if (part.words) return '';
  if (!part.choices) return flagFor(value, range, part);
  if (!part.range || !part.choices.includes(value)) return '';
  if ((part.normal || [part.range]).includes(value)) return /^(negative|non-reactive)$/i.test(value) ? 'Negative' : 'Normal';
  return part.abnormal || (/^(positive|reactive)$/i.test(value) ? value : 'Abnormal');
};

/** Where a value sits on a scale whose middle third is the normal range, from 0 to 1. */
export const positionIn = (value: string, range: string): number | null => {
  const n = readNumber(value), r = readRange(range);
  if (n === null || !r) return null;
  const low = r.low ?? 0;
  const place = r.high === undefined ? (n / low) / 3 : 1 / 3 + (n - low) / (r.high - low || 1) / 3;
  return Math.min(0.97, Math.max(0.03, place));
};
