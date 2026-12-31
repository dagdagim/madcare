"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.patientsByNumber = exports.readPatientNumber = void 0;
const hospitalTime_1 = require("../config/hospitalTime");
const repo_1 = require("../config/repo");
/** "MC-2026-000246", "mc 2026 246", "MC-246" or only "246". Null when it is not a patient number, such as a phone or a name. */
const readPatientNumber = (typed) => {
    const text = typeof typed === 'string' ? typed.trim() : '';
    const short = text.match(/^(?:MC[\s-]*)?(\d{1,6})$/i);
    if (short)
        return { digits: short[1].padStart(6, '0') };
    // Without MC the year must look like one, because 0911 223344 is a phone.
    const full = text.match(/^MC[\s-]*(\d{4})[\s-]*(\d{1,6})$/i) || text.match(/^(20\d\d)[\s-]+(\d{1,6})$/);
    return full ? { year: full[1], digits: full[2].padStart(6, '0') } : null;
};
exports.readPatientNumber = readPatientNumber;
/**
 * The files with this number, this year's first. The count goes on from year to year, so the last digits nearly always
 * mean one file, whatever its year. A number that was joined to an older file opens that file.
 */
const patientsByNumber = async (typed) => {
    const number = (0, exports.readPatientNumber)(typed);
    if (!number)
        return [];
    const { year, digits } = number;
    const files = year ? await repo_1.repos.patients.find({ patientId: `MC-${year}-${digits}` })
        : (await repo_1.repos.patients.find({ patientId: (0, repo_1.contains)(`-${digits}`) })).filter(p => p.patientId.endsWith(`-${digits}`));
    const thisYear = `MC-${(0, hospitalTime_1.localDate)().slice(0, 4)}-`;
    files.sort((a, b) => Number(b.patientId.startsWith(thisYear)) - Number(a.patientId.startsWith(thisYear)) || b.patientId.localeCompare(a.patientId));
    const open = await Promise.all(files.map(p => (p.mergedInto ? repo_1.repos.patients.findOne({ patientId: p.mergedInto }) : p)));
    return open.filter((p, i) => p && open.findIndex(x => x?.patientId === p.patientId) === i);
};
exports.patientsByNumber = patientsByNumber;
