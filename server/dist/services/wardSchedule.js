"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.endOf = exports.dueTimes = exports.EARLY_BY = exports.LATE_AFTER = exports.MIN_GAP_HOURS = exports.DOSE_TIMES = void 0;
const hospitalTime_1 = require("../config/hospitalTime");
/** Usual round times, in hospital time. The doctor can change them for each medicine. */
exports.DOSE_TIMES = {
    OD: ['08:00'], BID: ['08:00', '20:00'], TID: ['08:00', '14:00', '20:00'], QID: ['06:00', '12:00', '18:00', '22:00'],
    Q4H: ['02:00', '06:00', '10:00', '14:00', '18:00', '22:00'], Q6H: ['00:00', '06:00', '12:00', '18:00'], Q8H: ['06:00', '14:00', '22:00'],
    Q12H: ['08:00', '20:00'], NOCTE: ['21:00'], STAT: []
};
/** Shortest gap between two "when needed" doses. */
exports.MIN_GAP_HOURS = { OD: 24, NOCTE: 24, BID: 12, Q12H: 12, TID: 8, Q8H: 8, QID: 6, Q6H: 6, Q4H: 4 };
exports.LATE_AFTER = 60 * 60000;
exports.EARLY_BY = 60 * 60000;
/** Every moment an order is due between two dates. "When needed" medicines have no schedule. */
const dueTimes = (order, from, to) => {
    if (order.prn)
        return [];
    const start = new Date(order.startAt).getTime();
    const end = Math.min(order.endAt ? new Date(order.endAt).getTime() : Infinity, order.stoppedAt ? new Date(order.stoppedAt).getTime() : Infinity);
    const inside = (t) => t >= start && t < end && t >= from.getTime() && t < to.getTime();
    if (order.frequencyCode === 'STAT')
        return start >= from.getTime() && start < to.getTime() && end > start ? [new Date(start)] : [];
    const times = [];
    for (let day = (0, hospitalTime_1.localDate)(from); day <= (0, hospitalTime_1.localDate)(to); day = (0, hospitalTime_1.addDays)(day, 1)) {
        for (const time of order.times || []) {
            const t = (0, hospitalTime_1.at)(day, time);
            if (inside(t.getTime()))
                times.push(t);
        }
    }
    return times.sort((a, b) => a.getTime() - b.getTime());
};
exports.dueTimes = dueTimes;
const endOf = (startAt, days) => (days > 0 ? new Date(startAt.getTime() + days * hospitalTime_1.DAY) : undefined);
exports.endOf = endOf;
