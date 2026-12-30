const MINUTES = 15;
/** One place may be wrong this often for one account. The next number is for all places together, against guessing from many addresses. */
const FROM_ONE_PLACE = 5, FROM_EVERYWHERE = 50;

// Kept in memory: there is one server, and a restart only gives the tries back.
const tries = new Map<string, { count: number; until: number }>();

/** Counts a try before the password is checked, so many tries at the same moment are counted too. Returns the minutes to wait, or 0. */
export const countTry = (email: string, ip: string, now = Date.now()): number => {
  if (tries.size > 10000) for (const [key, t] of tries) if (t.until <= now) tries.delete(key);
  const limits: Array<[string, number]> = [[`place ${ip} ${email}`, FROM_ONE_PLACE], [`all ${email}`, FROM_EVERYWHERE]];
  const open = limits.map(([key, most]) => {
    const t = tries.get(key);
    return { key, most, t: t && t.until > now ? t : { count: 0, until: now + MINUTES * 60000 } };
  });
  const full = open.find(x => x.t.count >= x.most);
  if (full) return Math.ceil((full.t.until - now) / 60000);
  open.forEach(({ key, t }) => tries.set(key, { ...t, count: t.count + 1 }));
  return 0;
};

/** After the right password this place starts again. After a reset by the administrator every place does. */
export const forgetTries = (email: string, ip?: string) => {
  if (ip !== undefined) return void tries.delete(`place ${ip} ${email}`);
  for (const key of tries.keys()) if (key.endsWith(` ${email}`)) tries.delete(key);
};
