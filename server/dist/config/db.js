"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.closeDB = exports.connectDB = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
const connectDB = async () => {
    const mongoUri = process.env.MONGODB_URI || 'mongodb+srv://dagimbekele_db_user:zjskdnkn2r2q8y3E@cluster0.r0ggeeg.mongodb.net/medicare_db?retryWrites=true&w=majority';
    try {
        await mongoose_1.default.connect(mongoUri, {
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 10000,
        });
        console.log(`[Database] Successfully connected to MongoDB Atlas Cloud Database!`);
        return mongoUri;
    }
    catch (error) {
        console.warn('[Database] MongoDB Atlas connection unavailable, operating on in-memory store:', error?.message || error);
        return null;
    }
};
exports.connectDB = connectDB;
const closeDB = async () => {
    if (mongoose_1.default.connection.readyState !== 0) {
        await mongoose_1.default.disconnect();
    }
};
exports.closeDB = closeDB;
