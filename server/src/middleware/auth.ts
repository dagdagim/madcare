import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { isLive } from '../config/live';
import { repos } from '../config/repo';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
    department?: string;
  };
}

// The fallback can be read by anyone who has the code, so with it a stranger could sign in as the administrator.
if (isLive() && !process.env.JWT_SECRET) {
  console.error('[Sign-in] JWT_SECRET is not set. Add a long random text to the environment. The server did not start.');
  process.exit(1);
}
const JWT_SECRET = process.env.JWT_SECRET || 'only-for-trying-the-system-out';

export const generateToken = (user: any): string =>
  jwt.sign({ id: user._id, role: user.role, version: user.signInVersion || 0 }, JWT_SECRET, { expiresIn: '7d' });

/**
 * The person behind a sign-in, read from the database each time. So a closed account, a new password or another role
 * counts from the next click, not when the sign-in runs out after a week.
 */
export const signedIn = async (token: string): Promise<any | null> => {
  let claim: { id: string; version?: number };
  try {
    claim = jwt.verify(token, JWT_SECRET) as any;
  } catch {
    return null;
  }
  const user = await repos.users.findOne({ _id: claim.id });
  return user && !user.closedAt && (claim.version || 0) === user.signInVersion ? user : null;
};

const verify = (allowOldPassword: boolean) => async (req: AuthRequest, res: Response, next: NextFunction) => {
  const [kind, token] = (req.headers.authorization || '').split(' ');
  if (kind !== 'Bearer' || !token) return res.status(401).json({ message: 'Sign in first.' });
  let user;
  try {
    user = await signedIn(token);
  } catch {
    return res.status(503).json({ message: 'The database is not answering. Try again in a moment.' });
  }
  if (!user) return res.status(401).json({ message: 'Your sign-in has ended. Sign in again.' });
  if (user.mustChangePassword && !allowOldPassword) return res.status(403).json({ message: 'Choose your own password first.' });
  req.user = { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department };
  return next();
};
export const verifyToken = verify(false);
/** Only for the pages that a person needs to choose their own password. */
export const verifyAnyToken = verify(true);

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: 'User not authenticated' });
    }

    if (req.user.role === 'super_admin' || req.user.role === 'admin' || allowedRoles.includes(req.user.role)) {
      return next();
    }

    return res.status(403).json({ message: `Access denied. Requires one of roles: ${allowedRoles.join(', ')}` });
  };
};

/** Every signed-in role except patients, who use the portal endpoints for their own file. */
export const staffOnly = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role === 'patient') {
    return res.status(403).json({ message: 'Only hospital staff can open this.' });
  }
  return next();
};
