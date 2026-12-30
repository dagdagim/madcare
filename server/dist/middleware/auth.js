"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.staffOnly = exports.requireRole = exports.verifyAnyToken = exports.verifyToken = exports.signedIn = exports.generateToken = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const live_1 = require("../config/live");
const repo_1 = require("../config/repo");
// The fallback can be read by anyone who has the code, so with it a stranger could sign in as the administrator.
if ((0, live_1.isLive)() && !process.env.JWT_SECRET) {
    console.error('[Sign-in] JWT_SECRET is not set. Add a long random text to the environment. The server did not start.');
    process.exit(1);
}
const JWT_SECRET = process.env.JWT_SECRET || 'only-for-trying-the-system-out';
const generateToken = (user) => jsonwebtoken_1.default.sign({ id: user._id, role: user.role, version: user.signInVersion || 0 }, JWT_SECRET, { expiresIn: '7d' });
exports.generateToken = generateToken;
/**
 * The person behind a sign-in, read from the database each time. So a closed account, a new password or another role
 * counts from the next click, not when the sign-in runs out after a week.
 */
const signedIn = async (token) => {
    let claim;
    try {
        claim = jsonwebtoken_1.default.verify(token, JWT_SECRET);
    }
    catch {
        return null;
    }
    const user = await repo_1.repos.users.findOne({ _id: claim.id });
    return user && !user.closedAt && (claim.version || 0) === user.signInVersion ? user : null;
};
exports.signedIn = signedIn;
const verify = (allowOldPassword) => async (req, res, next) => {
    const [kind, token] = (req.headers.authorization || '').split(' ');
    if (kind !== 'Bearer' || !token)
        return res.status(401).json({ message: 'Sign in first.' });
    let user;
    try {
        user = await (0, exports.signedIn)(token);
    }
    catch {
        return res.status(503).json({ message: 'The database is not answering. Try again in a moment.' });
    }
    if (!user)
        return res.status(401).json({ message: 'Your sign-in has ended. Sign in again.' });
    if (user.mustChangePassword && !allowOldPassword)
        return res.status(403).json({ message: 'Choose your own password first.' });
    req.user = { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department };
    return next();
};
exports.verifyToken = verify(false);
/** Only for the pages that a person needs to choose their own password. */
exports.verifyAnyToken = verify(true);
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
