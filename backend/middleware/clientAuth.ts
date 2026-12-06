import { Request, Response, NextFunction } from 'express';
import ClientUser, { IClientUser } from '../models/clientUser.js';
import { COOKIE_NAMES, verifyToken } from '../utils/tokens.js';

export interface ClientAuthRequest extends Request {
    client?: IClientUser;
}

export const clientProtect = async (req: ClientAuthRequest, res: Response, next: NextFunction) => {
    const payload = verifyToken(req.cookies?.[COOKIE_NAMES.client.access], 'client_access');
    if (!payload) {
        return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    }

    try {
        const user = await ClientUser.findById(payload.userId);
        if (!user) {
            return res.status(401).json({ message: 'Account not found. Please sign in again.' });
        }
        if (user.status === 'Revoked') {
            return res.status(403).json({ message: 'Your access has been revoked by the store.' });
        }
        req.client = user;
        next();
    } catch (error) {
        next(error);
    }
};
