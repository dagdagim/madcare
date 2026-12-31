"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cardOf = exports.addMonths = exports.CARD_MONTHS = void 0;
const hospitalTime_1 = require("../config/hospitalTime");
const repo_1 = require("../config/repo");
const chapa_1 = require("./chapa");
/** A paid card fee covers every visit for this many months. After that the patient pays it again. */
exports.CARD_MONTHS = 2;
/** The same day some months later. 31 December becomes 28 February, because there is no 31st. */
const addMonths = (date, months) => {
    const [year, month, day] = date.split('-').map(Number);
    const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
    return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
};
exports.addMonths = addMonths;
/** The newest card fee this patient paid and the last day it covers. Null when none was ever paid. */
const cardOf = async (patientId) => {
    const bills = await repo_1.repos.invoices.find({ patientId, paymentStatus: 'PAID' }, { by: 'paidAt' });
    // A trial payment is no money, so it counts only while the hospital is still trying the system out.
    const paid = bills.find(i => i.items.some((x) => x.category === 'Registration') && (i.paymentMethod !== 'Chapa test' || (0, chapa_1.chapaStatus)().trial));
    if (!paid)
        return null;
    const paidOn = (0, hospitalTime_1.localDate)(paid.paidAt || paid.createdAt);
    return { paidOn, until: (0, exports.addMonths)(paidOn, exports.CARD_MONTHS) };
};
exports.cardOf = cardOf;
