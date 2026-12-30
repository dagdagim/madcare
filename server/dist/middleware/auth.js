"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.readToken = exports.staffOnly = exports.requireRole = exports.verifyToken = exports.generateToken = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const live_1 = require("../config/live");
// The fallback can be read by anyone who has the code, so with it a stranger could sign in as the administrator.
if ((0, live_1.isLive)() && !process.env.JWT_SECRET) {
    console.error('[Sign-in] JWT_SECRET is not set. Add a long random text to the environment. The server did not start.');
    process.exit(1);
}
const JWT_SECRET = process.env.JWT_SECRET || 'only-for-trying-the-system-out';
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
/** Every signed-in role except patients, who use the portal endpoints for their own file. */
const staffOnly = (req, res, next) => {
    if (!req.user || req.user.role === 'patient') {
        return res.status(403).json({ message: 'Only hospital staff can open this.' });
    }
    return next();
};
exports.staffOnly = staffOnly;
const readToken = (token) => jsonwebtoken_1.default.verify(token, JWT_SECRET);
exports.readToken = readToken;
