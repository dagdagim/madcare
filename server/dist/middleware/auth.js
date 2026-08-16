"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logAudit = exports.requireRole = exports.verifyToken = exports.generateToken = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const Schemas_1 = require("../models/Schemas");
const JWT_SECRET = process.env.JWT_SECRET || 'medicare-secret-key-2026-super-secure';
const generateToken = (payload) => {
    return jsonwebtoken_1.default.sign(payload, JWT_SECRET, { expiresIn: '7d' });
};
exports.generateToken = generateToken;
const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Authorization token required' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    }
    catch (error) {
        return res.status(401).json({ message: 'Invalid or expired token' });
    }
};
exports.verifyToken = verifyToken;
const requireRole = (allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'User not authenticated' });
        }
        if (req.user.role === 'super_admin' || req.user.role === 'admin' || allowedRoles.includes(req.user.role)) {
            return next();
        }
        return res.status(403).json({ message: `Access denied. Requires one of roles: ${allowedRoles.join(', ')}` });
    };
};
exports.requireRole = requireRole;
const logAudit = async (req, action, details, patientId) => {
    try {
        if (req.user) {
            await Schemas_1.AuditLog.create({
                userId: req.user.id,
                userName: req.user.name,
                userRole: req.user.role,
                action,
                details,
                patientId,
                ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1'
            });
        }
    }
    catch (err) {
        console.error('[AuditLog] Error logging action:', err);
    }
};
exports.logAudit = logAudit;
