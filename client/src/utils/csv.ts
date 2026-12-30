import { hospitalDate } from '../clinical/hospitalDay';

/** Excel runs a cell that starts with = + - or @ as a formula, so text like that gets an apostrophe in front. */
const cell = (value: unknown) => {
  const text = String(value ?? '');
  return `"${(typeof value === 'string' && /^[=+\-@\t]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export const downloadCsv = (name: string, rows: Array<Record<string, unknown>>) => {
  const keys = Object.keys(rows[0]);
  // The mark at the start tells Excel that the file is UTF-8, so Amharic names are shown correctly.
  const text = '\uFEFF' + [keys.map(cell).join(','), ...rows.map(r => keys.map(k => cell(r[k])).join(','))].join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  link.download = `${name}-${hospitalDate()}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};
