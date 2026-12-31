"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.createNumbered = exports.nextId = exports.repos = exports.toRow = exports.DatabaseError = exports.append = exports.plus = exports.contains = exports.endsWithDigits = exports.between = exports.atLeast = exports.before = exports.oneOf = exports.noneOf = exports.not = void 0;
const drizzle_orm_1 = require("drizzle-orm");
const client_1 = require("../db/client");
const schema = __importStar(require("../db/schema"));
/**
 * Conditions and changes that are more than "equals". They are objects made here, never plain JSON,
 * so a request body can not slip a condition into a query.
 */
class Op {
    build;
    constructor(build) {
        this.build = build;
    }
}
const not = (value) => new Op((c, cast) => (0, drizzle_orm_1.sql) `${c} is distinct from ${drizzle_orm_1.sql.param(cast(value), c)}`);
exports.not = not;
const noneOf = (values) => new Op((c, cast) => (0, drizzle_orm_1.notInArray)(c, values.map(cast)));
exports.noneOf = noneOf;
const oneOf = (values) => new Op((c, cast) => {
    const known = values.filter(v => v !== null).map(cast);
    return (0, drizzle_orm_1.or)(known.length ? (0, drizzle_orm_1.inArray)(c, known) : (0, drizzle_orm_1.sql) `false`, values.includes(null) ? (0, drizzle_orm_1.isNull)(c) : undefined);
});
exports.oneOf = oneOf;
const before = (value) => new Op((c, cast) => (0, drizzle_orm_1.lt)(c, cast(value)));
exports.before = before;
const atLeast = (value) => new Op((c, cast) => (0, drizzle_orm_1.gte)(c, cast(value)));
exports.atLeast = atLeast;
const between = (from, to) => new Op((c, cast) => (0, drizzle_orm_1.and)((0, drizzle_orm_1.gte)(c, cast(from)), (0, drizzle_orm_1.lt)(c, cast(to))));
exports.between = between;
/** Phone numbers are written with and without spaces, so only the digits are compared. */
const endsWithDigits = (digits) => new Op(c => (0, drizzle_orm_1.sql) `regexp_replace(${c}, '\\D', '', 'g') like ${`%${digits}`}`);
exports.endsWithDigits = endsWithDigits;
const contains = (value) => new Op(c => (0, drizzle_orm_1.ilike)(c, `%${value.replace(/[\\%_]/g, '\\$&')}%`));
exports.contains = contains;
/** Changes worked out by the database, so two people saving at once do not undo each other. */
const plus = (amount) => new Op(c => (0, drizzle_orm_1.sql) `${c} + ${amount}`);
exports.plus = plus;
const append = (value) => new Op((c, cast) => (c.dataType === 'json' ? (0, drizzle_orm_1.sql) `${c} || ${drizzle_orm_1.sql.param(cast([value]), c)}` : (0, drizzle_orm_1.sql) `array_append(${c}, ${String(value)})`));
exports.append = append;
class DatabaseError extends Error {
    code;
    constructor(message, code) {
        super(message);
        this.code = code;
    }
}
exports.DatabaseError = DatabaseError;
const cast = (table, key, column) => (value) => {
    if (value === null || value === undefined)
        return null;
    const shape = schema.SHAPES[table]?.[key];
    if (shape) {
        const checked = shape.safeParse(value);
        if (checked.success)
            return checked.data;
        const first = checked.error.issues[0];
        throw new DatabaseError(`Check ${[key, ...first.path].join(', ')}: ${first.message}`, 'INVALID');
    }
    if (column.dataType === 'array')
        return (Array.isArray(value) ? value : [value]).filter(v => v !== null && v !== undefined).map(String);
    if (column.dataType === 'boolean')
        return value === true || value === 'true';
    if (column.dataType === 'date') {
        if (value === '')
            return null;
        const moment = new Date(value);
        if (Number.isNaN(moment.getTime()))
            throw new DatabaseError(`${key} is not a date.`, 'INVALID');
        return moment;
    }
    if (typeof value === 'object')
        throw new DatabaseError(`${key} must be a single value.`, 'INVALID');
    if (column.dataType === 'number') {
        if (value === '')
            return null;
        if (!Number.isFinite(Number(value)))
            throw new DatabaseError(`${key} is not a number.`, 'INVALID');
        return Number(value);
    }
    return String(value);
};
const explain = (err) => {
    const cause = err?.cause?.code ? err.cause : err;
    const field = cause?.column || cause?.constraint;
    if (cause?.code === '23505')
        return new DatabaseError('This record already exists.', 'DUPLICATE');
    if (cause?.code === '23503')
        return new DatabaseError('This record points to a patient, visit or order that does not exist.', 'UNKNOWN_LINK');
    if (cause?.code === '23502' || cause?.code === '23514')
        return new DatabaseError(`Check this value: ${field}.`, 'INVALID');
    // The full error holds the values of the query, so patients' details would reach the logs and the screen.
    return cause === err ? err : Object.assign(new Error('The database could not finish this. Try again.'), { code: cause?.code, detail: cause?.message });
};
const attempt = (work) => Promise.resolve(work).catch(err => { throw explain(err); });
/** Turns a loose object into column values: unknown fields are left out and "12" becomes 12. */
const toRow = (table, data, changing = false) => {
    const row = {};
    for (const [key, column] of Object.entries((0, drizzle_orm_1.getTableColumns)(table))) {
        if (key === 'seq' || !(key in data))
            continue;
        const convert = cast((0, drizzle_orm_1.getTableName)(table), key, column);
        const value = data[key] instanceof Op ? data[key].build(column, convert) : convert(data[key]);
        if (value === null && (column.notNull || !changing)) {
            if (!column.notNull || column.hasDefault || changing)
                continue;
            throw new DatabaseError(`${key} is missing.`, 'INVALID');
        }
        row[key] = value;
    }
    return row;
};
exports.toRow = toRow;
/** Empty columns are left out, so a record looks the same as the one that was saved. */
const toDoc = (row) => {
    if (!row)
        return null;
    const doc = {};
    for (const [key, value] of Object.entries(row))
        if (key !== 'seq' && value !== null)
            doc[key] = value;
    return doc;
};
const createRepo = (table) => {
    const columns = (0, drizzle_orm_1.getTableColumns)(table);
    const name = (0, drizzle_orm_1.getTableName)(table);
    const newest = (0, drizzle_orm_1.desc)(columns.seq);
    const where = (filter) => (0, drizzle_orm_1.and)(...Object.entries(filter).map(([key, want]) => {
        if (key === 'any')
            return (0, drizzle_orm_1.or)(...want.map(f => where(f)));
        const column = columns[key];
        if (!column)
            throw new Error(`${name} has no column ${key}`);
        const convert = cast(name, key, column);
        if (want instanceof Op)
            return want.build(column, convert);
        return want === null || want === undefined ? (0, drizzle_orm_1.isNull)(column) : (0, drizzle_orm_1.eq)(column, convert(want));
    }));
    // One record: the newest that fits. The filter is checked again while saving, so of two requests only one wins.
    const newestId = (filter) => (0, client_1.db)().select({ id: columns._id }).from(table).where(where(filter)).orderBy(newest).limit(1);
    return {
        /** Newest first. `by` sorts on a date column instead of the order of adding. */
        async find(filter = {}, options = {}) {
            const query = (0, client_1.db)().select().from(table).where(where(filter)).orderBy(...(options.by ? [(0, drizzle_orm_1.sql) `${columns[options.by]} desc nulls last`, newest] : [newest])).$dynamic();
            return (await attempt(options.limit ? query.limit(options.limit) : query)).map(toDoc);
        },
        async findOne(filter) {
            return toDoc((await attempt((0, client_1.db)().select().from(table).where(where(filter)).orderBy(newest).limit(1)))[0]);
        },
        async create(data) {
            return toDoc((await attempt((0, client_1.db)().insert(table).values((0, exports.toRow)(table, data)).returning()))[0]);
        },
        async updateOne(filter, changes) {
            const saved = await attempt((0, client_1.db)().update(table).set((0, exports.toRow)(table, changes, true)).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.inArray)(columns._id, newestId(filter)), where(filter))).returning());
            return toDoc(saved[0]);
        },
        async updateMany(filter, changes) {
            await attempt((0, client_1.db)().update(table).set((0, exports.toRow)(table, changes, true)).where(where(filter)));
        },
        async count(filter = {}) {
            return attempt((0, client_1.db)().$count(table, where(filter)));
        }
    };
};
exports.repos = {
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
/** Next free human-readable number, e.g. LAB-2026-000322. Skips numbers already taken. */
const nextId = async (repo, field, prefix, offset, pad = 6) => {
    const year = new Date().getFullYear();
    let n = (await repo.count()) + offset;
    for (;;) {
        const id = `${prefix}-${year}-${String(n).padStart(pad, '0')}`;
        if (!(await repo.findOne({ [field]: id })))
            return id;
        n++;
    }
};
exports.nextId = nextId;
/** Creates a record with a fresh number, retrying if a parallel request took it first. `data` may be built from the number. */
const createNumbered = async (repo, field, prefix, offset, data, pad = 6) => {
    for (let tries = 0;; tries++) {
        const id = await (0, exports.nextId)(repo, field, prefix, offset, pad);
        try {
            return await repo.create({ ...(typeof data === 'function' ? data(id) : data), [field]: id });
        }
        catch (err) {
            if (err?.code !== 'DUPLICATE' || tries >= 20)
                throw err;
        }
    }
};
exports.createNumbered = createNumbered;
