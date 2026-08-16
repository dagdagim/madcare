"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MemoryCollection = void 0;
// Lightweight embedded in-memory MongoDB-compatible query engine
class MemoryCollection {
    data = [];
    async find(filter = {}) {
        let result = [...this.data];
        if (filter.department && filter.department !== 'All') {
            result = result.filter(item => item.department === filter.department);
        }
        if (filter.status) {
            result = result.filter(item => item.status === filter.status);
        }
        if (filter.paymentStatus) {
            result = result.filter(item => item.paymentStatus === filter.paymentStatus);
        }
        if (filter.patientId) {
            result = result.filter(item => item.patientId === filter.patientId);
        }
        if (filter.visitId) {
            result = result.filter(item => item.visitId === filter.visitId);
        }
        return result;
    }
    async findOne(filter) {
        const list = await this.find(filter);
        return list.length > 0 ? list[0] : null;
    }
    async create(doc) {
        const newDoc = {
            _id: Math.random().toString(36).substring(2, 10),
            createdAt: new Date(),
            ...doc
        };
        this.data.push(newDoc);
        return newDoc;
    }
    async insertMany(docs) {
        const added = [];
        for (const doc of docs) {
            added.push(await this.create(doc));
        }
        return added;
    }
    async countDocuments(filter = {}) {
        const list = await this.find(filter);
        return list.length;
    }
    async updateOne(filter, update) {
        const item = await this.findOne(filter);
        if (item) {
            if (update.$set) {
                Object.assign(item, update.$set);
            }
            else {
                Object.assign(item, update);
            }
        }
    }
    async updateMany(filter, update) {
        const list = await this.find(filter);
        for (const item of list) {
            if (update.$set) {
                Object.assign(item, update.$set);
            }
            else {
                Object.assign(item, update);
            }
        }
    }
}
exports.MemoryCollection = MemoryCollection;
