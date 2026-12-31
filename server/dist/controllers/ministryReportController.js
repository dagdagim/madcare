"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMinistryReport = void 0;
const repo_1 = require("../config/repo");
const hospitalTime_1 = require("../config/hospitalTime");
const wardControllers_1 = require("./wardControllers");
const clinicalControllers_1 = require("./clinicalControllers");
/** Keep in step with WARDS in client/src/pages/InpatientPage.tsx. */
const BEDS = 48;
const AGE_GROUPS = ['0-4', '5-14', '15+'];
const ageGroup = (years) => (years < 5 ? '0-4' : years < 15 ? '5-14' : '15+');
const cell = (patient, when) => {
    const born = Date.parse(patient?.dob || '');
    const years = Number.isNaN(born) ? Number(patient?.age) : (new Date(when).getTime() - born) / (365.25 * hospitalTime_1.DAY);
    const sex = patient?.gender === 'Male' || patient?.gender === 'Female' ? patient.gender : 'Other';
    return Number.isFinite(years) ? `${sex} ${ageGroup(years)}` : `${sex} 15+`;
};
const add = (cells, key) => { cells[key] = (cells[key] || 0) + 1; };
const total = (cells) => Object.values(cells).reduce((a, b) => a + b, 0);
/** Counts by diagnosis, most frequent first. */
const tally = () => {
    const rows = new Map();
    return {
        add(code, name, key, suspected = false) {
            const id = (code || name).trim().toLowerCase();
            if (!rows.has(id))
                rows.set(id, { code: code || '', name: name.trim(), cells: {}, suspected: 0 });
            add(rows.get(id).cells, key);
            if (suspected)
                rows.get(id).suspected++;
        },
        list: () => [...rows.values()].map(r => ({ ...r, total: total(r.cells) })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    };
};
exports.getMinistryReport = (0, clinicalControllers_1.handler)(async (req, res) => {
    const { from, to } = req.query;
    if (!(0, hospitalTime_1.isDate)(from) || !(0, hospitalTime_1.isDate)(to) || to < from)
        throw new clinicalControllers_1.HttpError(400, 'Choose the first and last day of the report.');
    const start = (0, hospitalTime_1.at)(from), end = (0, hospitalTime_1.at)((0, hospitalTime_1.addDays)(to, 1));
    const days = Math.round((end.getTime() - start.getTime()) / hospitalTime_1.DAY);
    if (days > 366)
        throw new clinicalControllers_1.HttpError(400, 'A report can cover up to one year.');
    const during = (0, repo_1.between)(start, end);
    const inPeriod = (d) => d && new Date(d) >= start && new Date(d) < end;
    const [visits, admissions, labs, scans] = await Promise.all([
        repo_1.repos.visits.find({ registrationDate: during, status: (0, repo_1.not)('NO_SHOW') }), repo_1.repos.admissions.find(),
        repo_1.repos.labOrders.find({ completedAt: during, orderStatus: 'COMPLETED' }), repo_1.repos.radiologyOrders.find({ completedAt: during, orderStatus: 'COMPLETED' })
    ]);
    // "IP" marks people sent straight to a ward. Everyone else came through the outpatient or emergency desk.
    const attended = visits.filter(v => v.queueToken !== 'IP');
    const ids = [...new Set([...attended, ...admissions].map(x => x.patientId))];
    const [patients, history, notes] = await Promise.all([
        repo_1.repos.patients.find({ patientId: (0, repo_1.oneOf)(ids) }), repo_1.repos.visits.find({ patientId: (0, repo_1.oneOf)(ids), status: (0, repo_1.not)('NO_SHOW') }), repo_1.repos.consultations.find({ visitId: (0, repo_1.oneOf)(attended.map(v => v.visitId)), status: 'SIGNED' })
    ]);
    const patientOf = new Map(patients.map(p => [p.patientId, p]));
    const firstVisit = new Map();
    for (const v of history)
        firstVisit.set(v.patientId, Math.min(firstVisit.get(v.patientId) ?? Infinity, new Date(v.registrationDate).getTime()));
    const newVisits = {}, repeatVisits = {};
    for (const v of attended)
        add(new Date(v.registrationDate).getTime() === firstVisit.get(v.patientId) ? newVisits : repeatVisits, cell(patientOf.get(v.patientId), v.registrationDate));
    const outpatient = tally();
    for (const n of notes) {
        const visit = attended.find(v => v.visitId === n.visitId);
        const key = cell(patientOf.get(n.patientId), visit.registrationDate);
        const list = n.diagnoses?.length ? n.diagnoses : [{ name: n.primaryDiagnosis }];
        for (const d of list)
            if (d.name)
                outpatient.add(d.code, d.name, key, d.certainty === 'suspected');
    }
    const discharged = admissions.filter(a => a.status === 'DISCHARGED' && inPeriod(a.dischargeDate));
    const illness = tally(), deaths = tally();
    const outcomes = {}, deathCells = {};
    let stayDays = 0;
    for (const a of discharged) {
        const key = cell(patientOf.get(a.patientId), a.admissionDate);
        add(outcomes, wardControllers_1.OUTCOMES[a.outcome] || 'Not recorded');
        stayDays += Math.max(1, Math.round((new Date(a.dischargeDate).getTime() - new Date(a.admissionDate).getTime()) / hospitalTime_1.DAY));
        const name = a.dischargeDiagnosis || 'Not recorded';
        illness.add(a.dischargeDiagnosisCode, name, key);
        if (a.outcome === 'DIED') {
            deaths.add(a.dischargeDiagnosisCode, name, key);
            add(deathCells, key);
        }
    }
    const lastMoment = Math.min(end.getTime(), Date.now());
    const bedDays = admissions.reduce((sum, a) => {
        const inFrom = Math.max(start.getTime(), new Date(a.admissionDate).getTime());
        const inTo = Math.min(lastMoment, a.dischargeDate ? new Date(a.dischargeDate).getTime() : Infinity);
        return sum + Math.max(0, inTo - inFrom) / hospitalTime_1.DAY;
    }, 0);
    const elapsed = Math.max(0, lastMoment - start.getTime()) / hospitalTime_1.DAY;
    const admitted = admissions.filter(a => inPeriod(a.admissionDate));
    const admittedCells = {};
    admitted.forEach(a => add(admittedCells, cell(patientOf.get(a.patientId), a.admissionDate)));
    const tests = new Map();
    for (const t of labs.flatMap(o => o.tests)) {
        const row = tests.get(t.testName) || { name: t.testName, done: 0, abnormal: 0 };
        row.done++;
        const flags = [t.flag, ...(t.analytes || []).map((a) => a.flag)];
        if (flags.some(f => f && !['Normal', 'Negative'].includes(f)))
            row.abnormal++;
        tests.set(t.testName, row);
    }
    const imaging = {};
    scans.forEach(s => add(imaging, s.modality));
    const round = (n) => Math.round(n * 10) / 10;
    return res.json({
        from, to, days, ageGroups: AGE_GROUPS, generatedAt: new Date(), complete: end.getTime() <= Date.now(),
        visits: { new: newVisits, repeat: repeatVisits, total: attended.length, emergency: attended.filter(v => v.visitType === 'Emergency' || /^E-/.test(v.queueToken)).length, unsigned: attended.length - notes.length },
        outpatientDiagnoses: outpatient.list(),
        inpatients: {
            admitted: admitted.length, admittedCells, discharged: discharged.length, outcomes, deaths: total(deathCells), deathCells,
            stillIn: admissions.filter(a => new Date(a.admissionDate) < end && (!a.dischargeDate || new Date(a.dischargeDate) >= end)).length,
            beds: BEDS, bedDays: round(bedDays), averageStay: discharged.length ? round(stayDays / discharged.length) : null,
            occupancy: elapsed ? round((bedDays / (BEDS * elapsed)) * 100) : null, turnover: round(discharged.length / BEDS)
        },
        inpatientDiagnoses: illness.list(), causesOfDeath: deaths.list(),
        laboratory: [...tests.values()].sort((a, b) => b.done - a.done), imaging: Object.entries(imaging).map(([name, done]) => ({ name, done })).sort((a, b) => b.done - a.done)
    });
});
