import dotenv from 'dotenv';

dotenv.config();

export const isProduction = process.env.NODE_ENV === 'production';
export const isTest = process.env.NODE_ENV === 'test';

function splitList(value?: string): string[] {
    return value ? value.split(',').map((o) => o.trim()).filter(Boolean) : [];
}

function buildCorsOrigins(): string[] {
    const origins = [
        ...splitList(process.env.CORS_ORIGINS),
        process.env.CLIENT_PORTAL_URL,
        process.env.ADMIN_PORTAL_URL,
    ].filter((o): o is string => Boolean(o));

    if (origins.length === 0) {
        origins.push('http://localhost:3000', 'http://localhost:3001');
    }
    return [...new Set(origins.map((o) => o.replace(/\/$/, '')))];
}

type SameSite = 'lax' | 'strict' | 'none';

/**
 * Cookie options shared by every auth cookie.
 *
 * In production the portals call the API through a same-origin Vercel rewrite
 * (`/api/*` -> backend), so `lax` would be enough. `none` is kept as the
 * production default so the API also keeps working when a portal is pointed
 * directly at the backend domain. Override with COOKIE_SAMESITE.
 */
export function getCookieOptions() {
    const configured = process.env.COOKIE_SAMESITE?.toLowerCase() as SameSite | undefined;
    const sameSite: SameSite = configured ?? (isProduction ? 'none' : 'lax');
    return {
        httpOnly: true,
        sameSite,
        secure: sameSite === 'none' ? true : isProduction,
        path: '/',
    };
}

export function getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('Server configuration error: JWT_SECRET is not set.');
    }
    return secret;
}

export const config = {
    corsOrigins: buildCorsOrigins(),
    clientPortalUrl: (process.env.CLIENT_PORTAL_URL || 'http://localhost:3001').replace(/\/$/, ''),
    adminPortalUrl: (process.env.ADMIN_PORTAL_URL || 'http://localhost:3000').replace(/\/$/, ''),
    allowPublicRegistration: process.env.ALLOW_PUBLIC_REGISTRATION === 'true',
    demoMode: process.env.DEMO_MODE !== 'false',
    cronSecret: process.env.CRON_SECRET,
};
