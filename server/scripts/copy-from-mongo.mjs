// Copies every record from MongoDB to PostgreSQL. MongoDB is only read, never changed.
//
//   npm run build
//   npm run db:copy -- --check     read and check everything, write nothing
//   npm run db:copy                copy into an empty PostgreSQL
//   npm run db:copy -- --refresh   copy again over an earlier copy, before anyone has worked in PostgreSQL
//
// The old program wrote "O+" for every patient whose blood group was not known, so an O+ in it may be false. If there are any, choose:
//   --blood-group-unknown   O+ becomes "Unknown" until the patient is tested (safer)
//   --blood-group-keep      O+ is copied as it is
//
// Both addresses come from the environment or from server/.env: MONGODB_URI and DATABASE_URL.
import 'dotenv/config';
import { isDeepStrictEqual } from 'node:util';
import bcrypt from 'bcryptjs';
import { MongoClient } from 'mongodb';
import { sql, getTableColumns, getTableName } from 'drizzle-orm';
import * as schema from '../dist/db/schema.js';
import { closeDB, connectTo } from '../dist/db/client.js';
import { toRow } from '../dist/config/repo.js';
import { DEMO_PASSWORD } from '../dist/services/passwords.js';

// In this order, so that a patient is there before the patient's visits.
const COPIES = [
  ['users', schema.users], ['patients', schema.patients], ['visits', schema.visits], ['vitalsigns', schema.vitalSigns], ['consultations', schema.consultations],
  ['laboratoryorders', schema.laboratoryOrders], ['radiologyorders', schema.radiologyOrders], ['prescriptions', schema.prescriptions], ['medicines', schema.medicines],
  ['invoices', schema.invoices], ['appointments', schema.appointments], ['admissions', schema.admissions], ['medicationorders', schema.medicationOrders],
  ['doserecords', schema.doseRecords], ['smsmessages', schema.smsMessages], ['notifications', schema.notifications], ['auditlogs', schema.auditLogs], ['payrollrecords', schema.payrollRecords]
];
const checkOnly = process.argv.includes('--check');
const refresh = process.argv.includes('--refresh');
const clearO = process.argv.includes('--blood-group-unknown'), keepO = process.argv.includes('--blood-group-keep');
const stop = message => { throw Object.assign(new Error(message), { plain: true }); };

/** The names of fields that the new tables have no place for. MongoDB's own _id and __v inside lists are not data. */
const lostFields = (from, to, path = '') => {
  if (from === null || typeof from !== 'object' || from instanceof Date || from._bsontype) return [];
  if (Array.isArray(from)) return from.flatMap((x, i) => lostFields(x, Array.isArray(to) ? to[i] : undefined, `${path}[]`));
  return Object.entries(from).flatMap(([key, value]) => {
    if (key === '__v' || key === '_id' || value === null || value === undefined) return [];
    const name = path ? `${path}.${key}` : key;
    return to && typeof to === 'object' && key in to ? lostFields(value, to[key], name) : value === '' ? [] : [name];
  });
};
const same = (a, b) => isDeepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
const batches = (rows, size) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size));

const readMongo = async mongo => {
  const problems = [], lost = new Map(), data = [];
  const known = COPIES.map(([name]) => name);
  const others = (await mongo.listCollections({}, { nameOnly: true }).toArray()).map(c => c.name).filter(n => !known.includes(n) && !n.startsWith('system.'));
  for (const [collection, table] of COPIES) {
    const rows = [];
    for await (const doc of mongo.collection(collection).find().sort({ _id: 1 })) {
      const id = String(doc._id);
      try {
        const row = toRow(table, { ...doc, _id: id });
        const missing = Object.entries(getTableColumns(table)).filter(([key, c]) => c.notNull && !c.hasDefault && key !== 'seq' && row[key] === undefined).map(([key]) => key);
        if (missing.length) throw new Error(`no ${missing.join(', ')}`);
        for (const field of lostFields(doc, row)) lost.set(`${collection}.${field}`, (lost.get(`${collection}.${field}`) || 0) + 1);
        rows.push(row);
      } catch (err) {
        problems.push(`${collection} ${id}: ${err.message}`);
      }
    }
    data.push({ table, name: getTableName(table), rows });
  }
  return { data, problems, lost, others };
};

/** Old records can break rules that are new, such as a visit whose patient was never saved. The rules are lifted while copying and put back after. */
const links = async db => (await db.execute(sql`
  select conrelid::regclass::text as "table", conname as name, pg_get_constraintdef(oid) as rule
  from pg_constraint where connamespace = current_schema()::regnamespace and contype in ('f', 'c') order by 1, 2`)).rows;
const id = name => sql.raw(name.split('.').map(part => `"${part.replace(/"/g, '')}"`).join('.'));

const main = async () => {
  const { MONGODB_URI, DATABASE_URL } = process.env;
  if (!MONGODB_URI) stop('MONGODB_URI is not set.');
  if (!DATABASE_URL && !checkOnly) stop('DATABASE_URL is not set.');

  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 10000, readPreference: 'primary' });
  let read;
  try {
    await client.connect();
    console.log(`Reading the MongoDB database "${client.db().databaseName}".`);
    read = await readMongo(client.db());
  } finally {
    await client.close();
  }
  const { data, problems, lost, others } = read;
  const total = data.reduce((sum, d) => sum + d.rows.length, 0);
  for (const d of data) console.log(`  ${d.name.padEnd(20)} ${d.rows.length}`);
  if (others.length) console.log(`Not copied, because the program does not use them: ${others.join(', ')}`);
  if (lost.size) console.log(`Fields that the program does not use and that stay behind:\n${[...lost].map(([f, n]) => `  ${f} (${n} records)`).join('\n')}`);
  if (problems.length) stop(`${problems.length} records can not be copied until they are corrected in MongoDB. Nothing was written.\n${problems.slice(0, 50).map(p => `  ${p}`).join('\n')}`);
  if (!total) stop('MongoDB holds no records. Check that MONGODB_URI names the right database.');
  const doubtful = data.find(d => d.table === schema.patients).rows.filter(p => p.bloodGroup === 'O+');
  if (doubtful.length) console.log(`${doubtful.length} patients have the blood group O+. The old program also wrote O+ when the group was not known, so these may be false.`);
  const demo = data.find(d => d.table === schema.users).rows.filter(u => bcrypt.compareSync(DEMO_PASSWORD, u.passwordHash));
  if (demo.length) console.log(`${demo.length} accounts still have the public demo password. They can not sign in on the live site until they get a new one:\n${demo.map(u => `  ${u.email} (${u.role})`).join('\n')}\nFor the first administrator run: npm run account -- EMAIL`);
  if (checkOnly) return console.log(`All ${total} records can be copied. Nothing was written.`);

  if (doubtful.length && clearO === keepO) stop('Choose --blood-group-unknown (safer) or --blood-group-keep. Nothing was written.');
  if (clearO) for (const p of doubtful) p.bloodGroup = 'Unknown';

  const db = await connectTo(DATABASE_URL);
  for (const d of data) {
    const there = (await db.select({ id: getTableColumns(d.table)._id }).from(d.table)).map(r => r.id);
    if (there.length && !refresh) stop(`PostgreSQL already holds records (${d.name}). Use an empty database, or --refresh to repeat an earlier copy.`);
    const old = new Set(d.rows.map(r => r._id));
    const added = there.filter(x => !old.has(x)).length;
    if (added) stop(`PostgreSQL holds ${added} records in ${d.name} that are not in MongoDB, so people already work in it. Copying again would undo their work. Nothing was written.`);
  }

  const rules = await links(db);
  await db.transaction(async tx => {
    for (const r of rules) await tx.execute(sql`alter table ${id(r.table)} drop constraint ${id(r.name)}`);
    for (const d of data) {
      const columns = getTableColumns(d.table);
      for (const part of batches(d.rows, 300)) {
        const insert = tx.insert(d.table).values(part);
        await (refresh ? insert.onConflictDoUpdate({ target: columns._id, set: Object.fromEntries(Object.entries(columns).filter(([k]) => k !== '_id' && k !== 'seq').map(([k]) => [k, sql`excluded.${sql.identifier(snake(k))}`])) }) : insert);
      }
    }
    for (const r of rules) await tx.execute(sql`alter table ${id(r.table)} add constraint ${id(r.name)} ${sql.raw(r.rule.replace(/ NOT VALID$/, ''))} not valid`);
  });

  const broken = [];
  for (const r of rules) {
    try {
      await db.execute(sql`alter table ${id(r.table)} validate constraint ${id(r.name)}`);
    } catch {
      broken.push(r);
      // A value rule is checked at every save, so it would block nurses from updating these old records. A link is not.
      if (r.rule.startsWith('CHECK')) await db.execute(sql`alter table ${id(r.table)} drop constraint ${id(r.name)}`);
    }
  }

  // Read everything back and compare it, field by field, with what was in MongoDB.
  const different = [];
  for (const d of data) {
    const saved = new Map((await db.select().from(d.table)).map(r => [r._id, r]));
    if (saved.size !== d.rows.length) different.push(`${d.name}: ${d.rows.length} expected, ${saved.size} found`);
    for (const row of d.rows) {
      const now = saved.get(row._id) || {};
      for (const [key, value] of Object.entries(row)) if (!same(value, now[key])) different.push(`${d.name} ${row._id}: ${key}${typeof value === 'number' ? ` was ${value}, is ${now[key]}` : ''}`);
    }
  }
  if (different.length) stop(`${different.length} differences were found after copying:\n${different.slice(0, 50).map(x => `  ${x}`).join('\n')}`);
  console.log(`Copied ${total} records. Every record was read back from PostgreSQL and is the same.`);
  const report = (title, list) => list.length && console.log(`${title}\n${list.map(r => `  ${r.table}: ${r.rule.replace(/ NOT VALID$/, '')}`).join('\n')}`);
  report('Some old records point to a record that does not exist. They were kept, and new records must have the link:', broken.filter(r => r.rule.startsWith('FOREIGN')));
  report('Some old records hold a value that is not allowed any more. They were kept, and these rules were left out of the database:', broken.filter(r => r.rule.startsWith('CHECK')));
};
const snake = key => key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

main().catch(err => {
  console.error(err.plain ? err.message : `The copy stopped and nothing was saved: ${err.cause?.detail || err.cause?.message || err.message}`);
  process.exitCode = 1;
}).finally(closeDB);
