import { Request, Response } from 'express';
import { z } from 'zod';
import AdminUser from '../models/AdminUser.js';
import { AuthRequest } from '../middleware/auth.js';
import { config } from '../utils/config.js';
import { sendEmailVerificationEmail, sendPasswordChangedEmail, isEmailConfigured } from '../utils/email.js';
import { logAudit } from '../utils/audit.js';
import { badRequest, conflict, forbidden, HttpError, notFound, parseBody } from '../utils/http.js';
import { hashPassword, randomToken, verifyPassword } from '../utils/password.js';
import { serializeAdmin } from '../utils/serializers.js';
import { clearSession, COOKIE_NAMES, issueSession, verifyToken } from '../utils/tokens.js';

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

const email = z.email('Enter a valid email address.').transform((e) => e.trim().toLowerCase());
const password = z.string().min(8, 'Password must be at least 8 characters.').max(128);

const loginSchema = z.object({ email, password: z.string().min(1, 'Password is required.') });
const registerSchema = z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
    email,
    password,
});

function verificationUrl(token: string, address: string) {
    return `${config.adminPortalUrl}/verify-email?token=${token}&email=${encodeURIComponent(address)}`;
}

/**
 * Public merchant sign-up. Always creates a STORE_OWNER — the role is never
 * taken from the request body. When SMTP is not configured (e.g. local dev)
 * the account is verified immediately so the flow still works end to end.
 */
export async function createAdminUser(req: Request, res: Response) {
    const body = parseBody(registerSchema, req.body);

    if (await AdminUser.exists({ email: body.email })) {
        throw conflict('An account with this email already exists.');
    }

    const canEmail = isEmailConfigured();
    const token = randomToken();
    const user = await AdminUser.create({
        email: body.email,
        name: body.name,
        password: await hashPassword(body.password),
        role: 'STORE_OWNER',
        isEmailVerified: !canEmail,
        emailVerificationToken: canEmail ? token : undefined,
        emailVerificationExpires: canEmail ? new Date(Date.now() + VERIFICATION_TTL_MS) : undefined,
        passwordLastChangedAt: new Date(),
    });

    const emailSent = canEmail
        ? await sendEmailVerificationEmail({ recipientEmail: user.email, recipientName: user.name, verificationUrl: verificationUrl(token, user.email) })
        : false;

    logAudit('ADMIN_REGISTERED', user._id.toString(), user.role, { email: user.email });

    res.status(201).json({
        message: user.isEmailVerified
            ? 'Account created. You can sign in now.'
            : 'Account created. Check your inbox to verify your email.',
        requiresVerification: !user.isEmailVerified,
        emailSent,
        email: user.email,
    });
}

export async function loginAdminUser(req: Request, res: Response) {
    const body = parseBody(loginSchema, req.body);
    const user = await AdminUser.findOne({ email: body.email }).select('+password');

    if (!user) throw new HttpError(401, 'Incorrect email or password.');

    if (user.lockedUntil && user.lockedUntil > new Date()) {
        const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
        throw forbidden(`Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
    }

    const { ok, legacy } = await verifyPassword(body.password, user.password);
    if (!ok) {
        // Demo accounts are shared publicly, so they are never locked out.
        if (!user.isDemo) {
            user.loginAttempts = (user.loginAttempts || 0) + 1;
            if (user.loginAttempts >= LOCKOUT_THRESHOLD) {
                user.lockedUntil = new Date(Date.now() + LOCKOUT_MS);
                user.loginAttempts = 0;
            }
            await user.save({ timestamps: false });
        }
        throw new HttpError(401, 'Incorrect email or password.');
    }

    if (!user.isEmailVerified) {
        throw new HttpError(403, 'Please verify your email before signing in.', { code: 'EMAIL_NOT_VERIFIED' });
    }

    if (legacy) user.password = await hashPassword(body.password);
    user.loginAttempts = 0;
    user.lockedUntil = undefined;
    user.lastLoginAt = new Date();
    await user.save({ timestamps: false });

    issueSession(res, 'admin', user._id.toString());
    logAudit('ADMIN_LOGIN', user._id.toString(), user.role, { email: user.email });

    res.json({ message: 'Signed in.', user: serializeAdmin(user) });
}

export async function refreshAdminToken(req: Request, res: Response) {
    const payload = verifyToken(req.cookies?.[COOKIE_NAMES.admin.refresh], 'admin_refresh');
    if (!payload) throw new HttpError(401, 'Your session has expired. Please sign in again.');

    const user = await AdminUser.findById(payload.userId);
    if (!user || !user.isEmailVerified) throw new HttpError(401, 'Your session has expired. Please sign in again.');

    issueSession(res, 'admin', user._id.toString());
    res.json({ message: 'Session refreshed.', user: serializeAdmin(user) });
}

/** Logout is intentionally unauthenticated so it can always clear cookies. */
export async function logoutAdminUser(_req: Request, res: Response) {
    clearSession(res, 'admin');
    res.json({ message: 'Signed out.' });
}

export async function getMe(req: AuthRequest, res: Response) {
    res.json({ user: serializeAdmin(req.user!) });
}

export async function updateMe(req: AuthRequest, res: Response) {
    const body = parseBody(
        z.object({ name: z.string().trim().min(2).max(80).optional(), avatarUrl: z.url().or(z.literal('')).optional() }),
        req.body,
    );
    const user = req.user!;
    if (body.name !== undefined) user.name = body.name;
    if (body.avatarUrl !== undefined) user.avatarUrl = body.avatarUrl || undefined;
    await user.save();
    res.json({ message: 'Profile updated.', user: serializeAdmin(user) });
}

export async function changeOwnPassword(req: AuthRequest, res: Response) {
    const body = parseBody(z.object({ currentPassword: z.string().min(1), newPassword: password }), req.body);
    const user = await AdminUser.findById(req.user!._id).select('+password');
    if (!user) throw notFound('Account not found.');
    if (user.isDemo) throw forbidden('Demo account passwords cannot be changed.');

    const { ok } = await verifyPassword(body.currentPassword, user.password);
    if (!ok) throw badRequest('Your current password is incorrect.');

    user.password = await hashPassword(body.newPassword);
    user.passwordLastChangedAt = new Date();
    await user.save();
    logAudit('ADMIN_PASSWORD_CHANGED', user._id.toString(), user.role, { self: true });
    res.json({ message: 'Password changed.' });
}

/** Super admin: set a new password for another admin account. */
export async function changeAdminPassword(req: AuthRequest, res: Response) {
    const body = parseBody(z.object({ email, newPassword: password }), req.body);
    const target = await AdminUser.findOne({ email: body.email }).select('+password');
    if (!target) throw notFound('Admin account not found.');
    if (target.isDemo) throw forbidden('Demo account passwords cannot be changed.');
    if (req.user!.isDemo && !target.demoSandbox) throw forbidden('The demo admin can only manage demo accounts.');

    target.password = await hashPassword(body.newPassword);
    target.passwordLastChangedAt = new Date();
    target.lockedUntil = undefined;
    target.loginAttempts = 0;
    await target.save();

    const emailSent =
        target.email !== req.user!.email
            ? await sendPasswordChangedEmail({
                  recipientEmail: target.email,
                  recipientName: target.name,
                  newPassword: body.newPassword,
                  changedBy: req.user!.name,
                  portalUrl: config.adminPortalUrl,
              })
            : false;

    logAudit('ADMIN_PASSWORD_RESET', target._id.toString(), req.user!.role, { by: req.user!.email });
    res.json({ message: 'Password updated.', emailSent });
}

export async function verifyEmail(req: Request, res: Response) {
    const body = parseBody(z.object({ email, token: z.string().min(10) }), req.body);
    const user = await AdminUser.findOne({ email: body.email }).select('+emailVerificationToken');
    if (!user) throw badRequest('This verification link is invalid.');
    if (user.isEmailVerified) return res.json({ message: 'Your email is already verified. You can sign in.' });

    if (!user.emailVerificationToken || user.emailVerificationToken !== body.token) {
        throw badRequest('This verification link is invalid.');
    }
    if (user.emailVerificationExpires && user.emailVerificationExpires < new Date()) {
        throw badRequest('This verification link has expired. Request a new one from the sign-in page.');
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save({ timestamps: false });
    res.json({ message: 'Email verified. You can sign in now.' });
}

export async function resendVerificationEmail(req: Request, res: Response) {
    const body = parseBody(z.object({ email }), req.body);
    const user = await AdminUser.findOne({ email: body.email });
    // Same answer whether or not the account exists, so emails cannot be probed.
    const generic = { message: 'If that account needs verification, a new email is on its way.' };
    if (!user || user.isEmailVerified) return res.json(generic);

    const token = randomToken();
    user.emailVerificationToken = token;
    user.emailVerificationExpires = new Date(Date.now() + VERIFICATION_TTL_MS);
    await user.save({ timestamps: false });
    await sendEmailVerificationEmail({ recipientEmail: user.email, recipientName: user.name, verificationUrl: verificationUrl(token, user.email) });
    res.json(generic);
}
