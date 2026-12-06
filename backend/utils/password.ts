import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const SALT_ROUNDS = 10;

export function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
}

function sha256Base64(value: string): string {
    return crypto.createHash('sha256').update(value).digest('base64');
}

/**
 * Verifies a password against a bcrypt hash.
 *
 * An earlier version of the portals SHA-256 hashed passwords in the browser
 * before sending them, so some stored hashes are bcrypt(sha256(password)) or
 * bcrypt(sha256(sha256(password))). Those still verify, and `legacy` tells the
 * caller to re-hash the plain password so the account is migrated on login.
 */
export async function verifyPassword(password: string, hash: string | undefined): Promise<{ ok: boolean; legacy: boolean }> {
    if (!hash || !password) return { ok: false, legacy: false };

    if (await bcrypt.compare(password, hash)) return { ok: true, legacy: false };

    const once = sha256Base64(password);
    if (await bcrypt.compare(once, hash)) return { ok: true, legacy: true };

    if (await bcrypt.compare(sha256Base64(once), hash)) return { ok: true, legacy: true };

    return { ok: false, legacy: false };
}

/** A readable, random temporary password such as `Gp-7Kq4-x9Tm`. */
export function generateTempPassword(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const pick = (n: number) =>
        Array.from(crypto.randomBytes(n), (b) => alphabet[b % alphabet.length]).join('');
    return `Gp-${pick(4)}-${pick(4)}`;
}

export function randomToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
}
