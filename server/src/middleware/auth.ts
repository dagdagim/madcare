import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuditLog } from '../models/Schemas';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
    department?: string;
  };
}

const JWT_SECRET = process.env.JWT_SECRET || 'medicare-secret-key-2026-super-secure';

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

export const logAudit = async (req: AuthRequest, action: string, details: string, patientId?: string) => {
  try {
    if (req.user) {
      await AuditLog.create({
        userId: req.user.id,
        userName: req.user.name,
        userRole: req.user.role,
        action,
        details,
        patientId,
        ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1'
      });
    }
  } catch (err) {
    console.error('[AuditLog] Error logging action:', err);
  }
};
