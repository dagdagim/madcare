import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { isLive } from '../config/live';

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

export const generateToken = (payload: object): string => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
};

export const verifyToken = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authorization token required' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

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

export const readToken = (token: string) => jwt.verify(token, JWT_SECRET) as { id: string; role: string };
