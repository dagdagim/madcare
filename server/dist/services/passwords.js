"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.temporaryPassword = exports.passwordFits = exports.hashPassword = exports.passwordProblem = exports.DEMO_PASSWORD = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = require("crypto");
/** Every demo account has this one, and it can be read in the code, so it never opens a live server. */
exports.DEMO_PASSWORD = 'password123';
const COMMON = ['password', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'qwerty', 'qwertyuiop', 'abcdefgh', 'abcd', 'admin', 'administrator', 'welcome', 'iloveyou', 'letmein', 'medicare', 'medcare', 'hospital', 'ethiopia', 'addisababa', 'changeme'];
/** What is wrong with a new password, or nothing. */
const passwordProblem = (password, user = {}) => {
    const text = typeof password === 'string' ? password : '';
    if (text.length < 8)
        return 'Use at least 8 characters.';
    if (Buffer.byteLength(text) > 72)
        return 'This password is too long. Use a shorter one.'; // bcrypt reads no further.
    const plain = text.toLowerCase();
    const word = plain.replace(/[\d\s!._#*-]+$/, '').replace(/\s/g, ''); // "Hospital2026!" is still "hospital".
    const own = [...(user.name || '').split(/\s+/), (user.email || '').split('@')[0]].map(x => x.toLowerCase()).filter(x => x.length > 2);
    if (/^\d+$/.test(plain) || new Set(plain).size < 4 || COMMON.includes(word) || own.includes(word))
        return 'This password is easy to guess. Try three or four words that only you would put together.';
    return undefined;
};
exports.passwordProblem = passwordProblem;
const hashPassword = (password) => bcryptjs_1.default.hash(password, 10);
exports.hashPassword = hashPassword;
// Compared when the email is unknown, so the answer takes as long and does not show which emails have an account.
const NOBODY = bcryptjs_1.default.hashSync('nobody', 10);
const passwordFits = async (password, hash) => (await bcryptjs_1.default.compare(String(password || ''), hash || NOBODY)) && !!hash;
exports.passwordFits = passwordFits;
/** Easy to read out and to type once: "kofa-meru-4821-tibe". */
const temporaryPassword = () => {
    const pick = (from) => from[(0, crypto_1.randomInt)(from.length)];
    const word = () => pick('bdfgkmnrst') + pick('aeiu') + pick('bdfgkmnrst') + pick('aeiu');
    return [word(), word(), String((0, crypto_1.randomInt)(1000, 10000)), word()].join('-');
};
exports.temporaryPassword = temporaryPassword;
