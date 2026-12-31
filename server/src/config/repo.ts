import { and, desc, eq, getTableColumns, getTableName, gte, ilike, inArray, isNull, lt, notInArray, or, sql, SQL } from 'drizzle-orm';
import { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { db } from '../db/client';
import * as schema from '../db/schema';

type Filter = Record<string, any>;

/**
 * Conditions and changes that are more than "equals". They are objects made here, never plain JSON,
 * so a request body can not slip a condition into a query.
 */
class Op {
  constructor(public build: (column: PgColumn, cast: (v: unknown) => any) => SQL | undefined) {}
}
export const not = (value: unknown) => new Op((c, cast) => sql`${c} is distinct from ${sql.param(cast(value), c)}`);
export const noneOf = (values: unknown[]) => new Op((c, cast) => notInArray(c, values.map(cast)));
export const oneOf = (values: unknown[]) => new Op((c, cast) => {
  const known = values.filter(v => v !== null).map(cast);
  return or(known.length ? inArray(c, known) : sql`false`, values.includes(null) ? isNull(c) : undefined);
});
export const before = (value: unknown) => new Op((c, cast) => lt(c, cast(value)));
export const atLeast = (value: unknown) => new Op((c, cast) => gte(c, cast(value)));
export const between = (from: Date, to: Date) => new Op((c, cast) => and(gte(c, cast(from)), lt(c, cast(to))));
/** Phone numbers are written with and without spaces, so only the digits are compared. */
export const endsWithDigits = (digits: string) => new Op(c => sql`regexp_replace(${c}, '\\D', '', 'g') like ${`%${digits}`}`);
export const contains = (value: string) => new Op(c => ilike(c, `%${value.replace(/[\\%_]/g, '\\$&')}%`));
/** Changes worked out by the database, so two people saving at once do not undo each other. */
export const plus = (amount: number) => new Op(c => sql`${c} + ${amount}`);
export const append = (value: unknown) => new Op((c, cast) => (c.dataType === 'json' ? sql`${c} || ${sql.param(cast([value]), c)}` : sql`array_append(${c}, ${String(value)})`));

export class DatabaseError extends Error {
  constructor(message: string, public code: 'DUPLICATE' | 'UNKNOWN_LINK' | 'INVALID') {
    super(message);
  }
}

const cast = (table: string, key: string, column: PgColumn) => (value: unknown): any => {
  if (value === null || value === undefined) return null;
  const shape = schema.SHAPES[table]?.[key];
  if (shape) {
    const checked = shape.safeParse(value);
    if (checked.success) return checked.data;
    const first = checked.error.issues[0];
    throw new DatabaseError(`Check ${[key, ...first.path].join(', ')}: ${first.message}`, 'INVALID');
  }
  if (column.dataType === 'array') return (Array.isArray(value) ? value : [value]).filter(v => v !== null && v !== undefined).map(String);
  if (column.dataType === 'boolean') return value === true || value === 'true';
  if (column.dataType === 'date') {
    if (value === '') return null;
    const moment = new Date(value as any);
    if (Number.isNaN(moment.getTime())) throw new DatabaseError(`${key} is not a date.`, 'INVALID');
    return moment;
  }
  if (typeof value === 'object') throw new DatabaseError(`${key} must be a single value.`, 'INVALID');
  if (column.dataType === 'number') {
    if (value === '') return null;
    if (!Number.isFinite(Number(value))) throw new DatabaseError(`${key} is not a number.`, 'INVALID');
    return Number(value);
  }
  return String(value);
};

const explain = (err: any): any => {
  const cause = err?.cause?.code ? err.cause : err;
  const field = cause?.column || cause?.constraint;
  if (cause?.code === '23505') return new DatabaseError('This record already exists.', 'DUPLICATE');
  if (cause?.code === '23503') return new DatabaseError('This record points to a patient, visit or order that does not exist.', 'UNKNOWN_LINK');
  if (cause?.code === '23502' || cause?.code === '23514') return new DatabaseError(`Check this value: ${field}.`, 'INVALID');
  // The full error holds the values of the query, so patients' details would reach the logs and the screen.
  return cause === err ? err : Object.assign(new Error('The database could not finish this. Try again.'), { code: cause?.code, detail: cause?.message });
};
const attempt = <T>(work: PromiseLike<T>): Promise<T> => Promise.resolve(work).catch(err => { throw explain(err); });

/** Turns a loose object into column values: unknown fields are left out and "12" becomes 12. */
export const toRow = (table: PgTable, data: any, changing = false) => {
  const row: Record<string, any> = {};
  for (const [key, column] of Object.entries(getTableColumns(table)) as Array<[string, PgColumn]>) {
    if (key === 'seq' || !(key in data)) continue;
    const convert = cast(getTableName(table), key, column);
    const value = data[key] instanceof Op ? data[key].build(column, convert) : convert(data[key]);
    if (value === null && (column.notNull || !changing)) {
      if (!column.notNull || column.hasDefault || changing) continue;
      throw new DatabaseError(`${key} is missing.`, 'INVALID');
    }
    row[key] = value;
  }
  return row;
};

/** Empty columns are left out, so a record looks the same as the one that was saved. */
const toDoc = (row: any) => {
  if (!row) return null;
  const doc: any = {};
  for (const [key, value] of Object.entries(row)) if (key !== 'seq' && value !== null) doc[key] = value;
  return doc;
};

const createRepo = (table: PgTable) => {
  const columns = getTableColumns(table) as Record<string, PgColumn>;
  const name = getTableName(table);
  const newest = desc(columns.seq);
  const where = (filter: Filter): SQL | undefined => and(...Object.entries(filter).map(([key, want]) => {
    if (key === 'any') return or(...(want as Filter[]).map(f => where(f)));
    const column = columns[key];
    if (!column) throw new Error(`${name} has no column ${key}`);
    const convert = cast(name, key, column);
    if (want instanceof Op) return want.build(column, convert);
    return want === null || want === undefined ? isNull(column) : eq(column, convert(want));
  }));
  // One record: the newest that fits. The filter is checked again while saving, so of two requests only one wins.
  const newestId = (filter: Filter) => db().select({ id: columns._id }).from(table).where(where(filter)).orderBy(newest).limit(1);

  return {
    /** Newest first. `by` sorts on a date column instead of the order of adding. */
    async find(filter: Filter = {}, options: { by?: string; limit?: number } = {}): Promise<any[]> {
      const query = db().select().from(table).where(where(filter)).orderBy(...(options.by ? [sql`${columns[options.by]} desc nulls last`, newest] : [newest])).$dynamic();
      return (await attempt(options.limit ? query.limit(options.limit) : query)).map(toDoc);
    },
    async findOne(filter: Filter): Promise<any | null> {
      return toDoc((await attempt(db().select().from(table).where(where(filter)).orderBy(newest).limit(1)))[0]);
    },
    async create(data: any): Promise<any> {
      return toDoc((await attempt(db().insert(table).values(toRow(table, data)).returning()))[0]);
    },
    async updateOne(filter: Filter, changes: any): Promise<any | null> {
      const saved = await attempt(db().update(table).set(toRow(table, changes, true)).where(and(inArray(columns._id, newestId(filter)), where(filter))).returning());
      return toDoc((saved as any[])[0]);
    },
    async updateMany(filter: Filter, changes: any): Promise<void> {
      await attempt(db().update(table).set(toRow(table, changes, true)).where(where(filter)));
    },
    async count(filter: Filter = {}): Promise<number> {
      return attempt(db().$count(table, where(filter)));
    }
  };
};

export const repos = {
  users: createRepo(schema.users),
  patients: createRepo(schema.patients),
  visits: createRepo(schema.visits),
  vitals: createRepo(schema.vitalSigns),
  consultations: createRepo(schema.consultations),
  labOrders: createRepo(schema.laboratoryOrders),
  radiologyOrders: createRepo(schema.radiologyOrders),
  prescriptions: createRepo(schema.prescriptions),
  medicines: createRepo(schema.medicines),
  invoices: createRepo(schema.invoices),
  chapaPayments: createRepo(schema.chapaPayments),
  appointments: createRepo(schema.appointments),
  admissions: createRepo(schema.admissions),
  medicationOrders: createRepo(schema.medicationOrders),
  doseRecords: createRepo(schema.doseRecords),
  smsMessages: createRepo(schema.smsMessages),
  notifications: createRepo(schema.notifications),
  auditLogs: createRepo(schema.auditLogs),
  payroll: createRepo(schema.payrollRecords)
};

export type Repo = ReturnType<typeof createRepo>;

/** Next free human-readable number, e.g. LAB-2026-000322. Skips numbers already taken. */
export const nextId = async (repo: Repo, field: string, prefix: string, offset: number, pad = 6): Promise<string> => {
  const year = new Date().getFullYear();
  let n = (await repo.count()) + offset;
  for (;;) {
    const id = `${prefix}-${year}-${String(n).padStart(pad, '0')}`;
    if (!(await repo.findOne({ [field]: id }))) return id;
    n++;
  }
};

/** Creates a record with a fresh number, retrying if a parallel request took it first. `data` may be built from the number. */
export const createNumbered = async (repo: Repo, field: string, prefix: string, offset: number, data: any, pad = 6) => {
  for (let tries = 0; ; tries++) {
    const id = await nextId(repo, field, prefix, offset, pad);
    try {
      return await repo.create({ ...(typeof data === 'function' ? data(id) : data), [field]: id });
    } catch (err: any) {
      if (err?.code !== 'DUPLICATE' || tries >= 20) throw err;
    }
  }
};
