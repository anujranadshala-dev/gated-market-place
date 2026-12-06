import { Request, Response } from 'express';
import { z } from 'zod';
import ClientUser, { IClientUser } from '../models/clientUser.js';
import { ClientAuthRequest } from '../middleware/clientAuth.js';
import { addressSchema } from '../services/orders.js';
import { logAudit } from '../utils/audit.js';
import { badRequest, forbidden, HttpError, notFound, parseBody } from '../utils/http.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { serializeClientSelf } from '../utils/serializers.js';
import { clearSession, COOKIE_NAMES, issueSession, verifyToken } from '../utils/tokens.js';

const loginSchema = z.object({
    usernameOrEmail: z.string().trim().toLowerCase().min(1, 'Enter your username or email.'),
    password: z.string().min(1, 'Enter your password.'),
});

const newPassword = z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Za-z]/, 'Include at least one letter.')
    .regex(/[0-9]/, 'Include at least one number.');

const profileSchema = z.object({
    fullName: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80).optional(),
    mobileNumber: z.string().trim().max(20).optional(),
    avatarUrl: z.url().or(z.literal('')).optional(),
});

const addressBody = addressSchema.extend({
    label: z.string().trim().max(20).optional(),
    isDefault: z.boolean().optional(),
});

function me(user: IClientUser) {
    return { user: serializeClientSelf(user) };
}

export async function clientLogin(req: Request, res: Response) {
    const body = parseBody(loginSchema, req.body);
    const user = await ClientUser.findOne({
        $or: [{ username: body.usernameOrEmail }, { email: body.usernameOrEmail }],
    }).select('+password');

    if (!user) throw new HttpError(401, 'Incorrect username or password.');

    const { ok, legacy } = await verifyPassword(body.password, user.password);
    if (!ok) throw new HttpError(401, 'Incorrect username or password.');
    if (user.status === 'Revoked') throw forbidden('Your access has been revoked by the store. Contact the store owner.');

    if (legacy) user.password = await hashPassword(body.password);
    user.lastLoginAt = new Date();
    await user.save();

    issueSession(res, 'client', user._id.toString());
    logAudit('CLIENT_LOGIN', user._id.toString(), 'SHOP_USER', {});
    res.json({ message: 'Signed in.', ...me(user) });
}

export async function clientLogout(_req: Request, res: Response) {
    clearSession(res, 'client');
    res.json({ message: 'Signed out.' });
}

export async function refreshClientToken(req: Request, res: Response) {
    const payload = verifyToken(req.cookies?.[COOKIE_NAMES.client.refresh], 'client_refresh');
    if (!payload) throw new HttpError(401, 'Your session has expired. Please sign in again.');

    const user = await ClientUser.findById(payload.userId);
    if (!user || user.status === 'Revoked') throw new HttpError(401, 'Your session has expired. Please sign in again.');

    issueSession(res, 'client', user._id.toString());
    res.json({ message: 'Session refreshed.', ...me(user) });
}

export async function getClientMe(req: ClientAuthRequest, res: Response) {
    res.json(me(req.client!));
}

export async function updateClientProfile(req: ClientAuthRequest, res: Response) {
    const body = parseBody(profileSchema, req.body);
    const user = req.client!;
    if (body.fullName !== undefined) user.fullName = body.fullName;
    if (body.mobileNumber !== undefined) user.mobileNumber = body.mobileNumber;
    if (body.avatarUrl !== undefined) user.avatarUrl = body.avatarUrl || undefined;
    await user.save();
    res.json({ message: 'Profile updated.', ...me(user) });
}

/**
 * Changes the shopper's password. On first login (temporary password) the
 * current password is not asked again — they just signed in with it.
 */
export async function changeClientPassword(req: ClientAuthRequest, res: Response) {
    const body = parseBody(z.object({ currentPassword: z.string().optional(), newPassword }), req.body);
    const user = await ClientUser.findById(req.client!._id).select('+password');
    if (!user) throw notFound('Account not found.');
    if (user.isDemo) throw forbidden('Demo accounts are shared, so their password cannot be changed.');

    const isFirstLogin = !user.passwordLastChangedAt;
    if (!isFirstLogin) {
        const { ok } = await verifyPassword(body.currentPassword || '', user.password);
        if (!ok) throw badRequest('Your current password is incorrect.');
    }
    const { ok: sameAsOld } = await verifyPassword(body.newPassword, user.password);
    if (sameAsOld) throw badRequest('Choose a password different from your current one.');

    user.password = await hashPassword(body.newPassword);
    user.passwordLastChangedAt = new Date();
    if (user.status !== 'Revoked') user.status = 'Active';
    await user.save();

    logAudit('CLIENT_PASSWORD_CHANGED', user._id.toString(), 'SHOP_USER', {});
    res.json({ message: 'Password updated.', ...me(user) });
}

function syncDefault(user: IClientUser) {
    const addresses = user.savedAddresses;
    if (addresses.length > 0 && !addresses.some((a) => a.isDefault)) addresses[0].isDefault = true;
    const def = addresses.find((a) => a.isDefault);
    user.address = def ? def.toObject() : undefined;
}

export async function addClientAddress(req: ClientAuthRequest, res: Response) {
    const body = parseBody(addressBody, req.body);
    const user = req.client!;
    if (user.savedAddresses.length >= 10) throw badRequest('You can save up to 10 addresses.');

    if (body.isDefault) user.savedAddresses.forEach((a) => (a.isDefault = false));
    user.savedAddresses.push({ ...body, label: body.label || 'Home', isDefault: Boolean(body.isDefault) });
    syncDefault(user);
    await user.save();
    res.status(201).json({ message: 'Address saved.', ...me(user) });
}

export async function updateClientAddress(req: ClientAuthRequest, res: Response) {
    const body = parseBody(addressBody.partial(), req.body);
    const user = req.client!;
    const address = user.savedAddresses.id(req.params.id);
    if (!address) throw notFound('Address not found.');

    if (body.isDefault) user.savedAddresses.forEach((a) => (a.isDefault = false));
    address.set(body);
    syncDefault(user);
    await user.save();
    res.json({ message: 'Address updated.', ...me(user) });
}

export async function deleteClientAddress(req: ClientAuthRequest, res: Response) {
    const user = req.client!;
    const address = user.savedAddresses.id(req.params.id);
    if (!address) throw notFound('Address not found.');
    address.deleteOne();
    syncDefault(user);
    await user.save();
    res.json({ message: 'Address removed.', ...me(user) });
}

export async function setDefaultClientAddress(req: ClientAuthRequest, res: Response) {
    const user = req.client!;
    const address = user.savedAddresses.id(req.params.id);
    if (!address) throw notFound('Address not found.');
    const targetId = String(address._id);
    user.savedAddresses.forEach((a) => (a.isDefault = String(a._id) === targetId));
    syncDefault(user);
    await user.save();
    res.json({ message: 'Default address updated.', ...me(user) });
}
