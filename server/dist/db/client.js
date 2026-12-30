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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeDB = exports.isDatabaseUp = exports.connectDB = exports.connectTo = exports.isDemo = exports.db = void 0;
const path_1 = __importDefault(require("path"));
const drizzle_orm_1 = require("drizzle-orm");
const node_postgres_1 = require("drizzle-orm/node-postgres");
const migrator_1 = require("drizzle-orm/node-postgres/migrator");
const pg_1 = require("pg");
const live_1 = require("../config/live");
const migrations = { migrationsFolder: path_1.default.join(__dirname, '../../drizzle') };
const casing = 'snake_case';
let current = null;
let pool = null;
let demo = false;
/** The open database. Fails loudly if it is used before connectDB, so nothing is ever kept only in memory by accident. */
const db = () => {
    if (!current)
        throw new Error('The database is not connected.');
    return current;
};
exports.db = db;
const isDemo = () => demo;
exports.isDemo = isDemo;
const connectTo = async (url) => {
    pool = new pg_1.Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL_SIZE) || 10, connectionTimeoutMillis: 10000 });
    // An idle connection can be closed by the host. The pool opens a new one, so this must not stop the server.
    pool.on('error', err => console.warn('[Database] An idle connection was closed:', err.message));
    const opened = (0, node_postgres_1.drizzle)(pool, { casing });
    await opened.execute((0, drizzle_orm_1.sql) `select 1`);
    await (0, migrator_1.migrate)(opened, migrations);
    current = opened;
    return opened;
};
exports.connectTo = connectTo;
/** A small PostgreSQL inside this program, for trying the system out. Everything in it is lost when the server stops. */
const connectDemo = async () => {
    const { PGlite } = await Promise.resolve().then(() => __importStar(require('@electric-sql/pglite')));
    const { drizzle } = await Promise.resolve().then(() => __importStar(require('drizzle-orm/pglite')));
    const { migrate } = await Promise.resolve().then(() => __importStar(require('drizzle-orm/pglite/migrator')));
    const opened = drizzle(new PGlite(), { casing });
    await migrate(opened, migrations);
    current = opened;
    demo = true;
};
const wait = (ms) => new Promise(done => setTimeout(done, ms));
const connectDB = async () => {
    const url = process.env.DATABASE_URL;
    if (!url) {
        // On a live server this would look like it works while losing every record.
        if ((0, live_1.isLive)())
            throw new Error('DATABASE_URL is not set. Add the PostgreSQL address to the environment.');
        await connectDemo();
        console.warn('[Database] DATABASE_URL is not set. Using a demo database: records are lost when the server stops.');
        return;
    }
    for (let attempt = 1;; attempt++) {
        try {
            await (0, exports.connectTo)(url);
            console.log('[Database] Connected to PostgreSQL.');
            return;
        }
        catch (err) {
            await (0, exports.closeDB)();
            if (attempt >= 5)
                throw err;
            console.warn(`[Database] PostgreSQL did not answer (${err.cause?.message || err.message}). Trying again.`);
            await wait(attempt * 2000);
        }
    }
};
exports.connectDB = connectDB;
const isDatabaseUp = () => (0, exports.db)().execute((0, drizzle_orm_1.sql) `select 1`).then(() => true, () => false);
exports.isDatabaseUp = isDatabaseUp;
const closeDB = async () => {
    const open = pool;
    current = null;
    pool = null;
    await open?.end();
};
exports.closeDB = closeDB;
