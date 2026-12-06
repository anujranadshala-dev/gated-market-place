import { Request, Response, NextFunction } from 'express';
import AdminUser, { AdminRole, IAdminUser } from '../models/AdminUser.js';
import { COOKIE_NAMES, verifyToken } from '../utils/tokens.js';

export interface AuthRequest extends Request {
    user?: IAdminUser;
}

export const SUPER_ADMIN_ROLE = 'SUPER_ADMIN';

export const protect = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const payload = verifyToken(req.cookies?.[COOKIE_NAMES.admin.access], 'admin_access');
    if (!payload) {
        return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    }

    try {
        const user = await AdminUser.findById(payload.userId);
        if (!user) {
            return res.status(401).json({ message: 'Account not found. Please sign in again.' });
        }
        req.user = user;
        next();
    } catch (error) {
        next(error);
    }
};

/**
 * Restricts a route to the given roles. A SUPER_ADMIN may use every admin route;
 * data ownership for store owners is enforced inside the controllers.
 */
export const authorize = (...roles: AdminRole[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Please sign in.' });
        }
        if (req.user.role === SUPER_ADMIN_ROLE || roles.includes(req.user.role)) {
            return next();
        }
        return res.status(403).json({ message: 'Your role is not allowed to do this.' });
    };
};
