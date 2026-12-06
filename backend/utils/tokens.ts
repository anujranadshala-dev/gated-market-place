import { Response } from 'express';
import jwt from 'jsonwebtoken';
import { getCookieOptions, getJwtSecret } from './config.js';

export type TokenType = 'admin_access' | 'admin_refresh' | 'client_access' | 'client_refresh';

export interface TokenPayload extends jwt.JwtPayload {
    userId: string;
    type: TokenType;
}

const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const COOKIE_NAMES = {
    admin: { access: 'token', refresh: 'refreshToken' },
    client: { access: 'clientToken', refresh: 'clientRefreshToken' },
} as const;

function sign(userId: string, type: TokenType, ttlMs: number): string {
    return jwt.sign({ userId, type }, getJwtSecret(), { expiresIn: Math.floor(ttlMs / 1000) });
}

/** Verifies a token and checks that it is the expected kind (e.g. a refresh token is never accepted as an access token). */
export function verifyToken(token: string | undefined, expected: TokenType): TokenPayload | null {
    if (!token) return null;
    try {
        const decoded = jwt.verify(token, getJwtSecret()) as TokenPayload;
        return decoded.type === expected && decoded.userId ? decoded : null;
    } catch {
        return null;
    }
}

export function issueSession(res: Response, audience: 'admin' | 'client', userId: string): void {
    const names = COOKIE_NAMES[audience];
    const options = getCookieOptions();
    res.cookie(names.access, sign(userId, `${audience}_access`, ACCESS_TTL_MS), { ...options, maxAge: ACCESS_TTL_MS });
    res.cookie(names.refresh, sign(userId, `${audience}_refresh`, REFRESH_TTL_MS), { ...options, maxAge: REFRESH_TTL_MS });
}

export function clearSession(res: Response, audience: 'admin' | 'client'): void {
    const names = COOKIE_NAMES[audience];
    const options = getCookieOptions();
    res.clearCookie(names.access, options);
    res.clearCookie(names.refresh, options);
}
