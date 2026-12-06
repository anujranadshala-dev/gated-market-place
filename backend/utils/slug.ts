import crypto from 'crypto';
import { Model } from 'mongoose';

export function slugify(value: string): string {
    return (
        value
            .toLowerCase()
            .normalize('NFKD')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 60) || 'item'
    );
}

/** Returns a slug that is not used yet in the given collection, adding a short suffix if needed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function uniqueSlug(model: Model<any>, value: string, field = 'slug'): Promise<string> {
    const base = slugify(value);
    if (!(await model.exists({ [field]: base }))) return base;
    for (let i = 0; i < 5; i++) {
        const candidate = `${base}-${crypto.randomBytes(2).toString('hex')}`;
        if (!(await model.exists({ [field]: candidate }))) return candidate;
    }
    return `${base}-${Date.now().toString(36)}`;
}
