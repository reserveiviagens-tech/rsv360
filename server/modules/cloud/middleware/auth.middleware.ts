import { Request, Response, NextFunction } from 'express';

import { authenticateJwt, requireRole } from '../../../middleware/auth.middleware';

/**
 * C4 — cloud auth is fail-closed.
 * Real JWT + staff role. Never mock identity.
 * String ids for uploadedBy (varchar); omit global Request.user (numeric id).
 */
export interface AuthenticatedRequest extends Omit<Request, 'user'> {
  user?: {
    id: string;
    email: string;
    role: string;
  };
}

const requireCloudStaff = requireRole('admin', 'manager');

function bindCloudUser(req: Request): boolean {
  const user = req.user;
  const id = user?.id;
  if (!user || id == null || !Number.isFinite(id) || id <= 0) return false;
  (req as unknown as AuthenticatedRequest).user = {
    id: String(id),
    email: user.email || '',
    role: user.role || '',
  };
  return true;
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  await authenticateJwt(req, res, () => {
    if (res.headersSent) return;
    requireCloudStaff(req, res, () => {
      if (res.headersSent) return;
      if (!bindCloudUser(req)) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      return next();
    });
  });
}
