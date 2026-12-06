import { Response } from 'express';
import { z } from 'zod';
import AdminUser from '../models/AdminUser.js';
import ClientUser from '../models/clientUser.js';
import Order from '../models/order.js';
import Product from '../models/product.js';
import Store from '../models/store.js';
import { AuthRequest } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { sendStoreOwnerCredentialsEmail } from '../utils/email.js';
import { assertObjectId, badRequest, conflict, forbidden, notFound, parseBody } from '../utils/http.js';
import { generateTempPassword, hashPassword } from '../utils/password.js';
import { assertStoreAccess, computeStoreMetrics, DEMO_STORE_QUERY, isDemoSuperAdmin, ownerStoreId } from '../utils/scope.js';
import { serializeStore } from '../utils/serializers.js';
import { uniqueSlug } from '../utils/slug.js';

const optionalUrl = z.url('Enter a valid URL.').or(z.literal('')).optional();
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #4f46e5.').optional();

const brandingFields = {
    name: z.string().trim().min(2, 'Store name must be at least 2 characters.').max(80),
    description: z.string().trim().max(500).optional(),
    category: z.string().trim().max(40).optional(),
    logoUrl: optionalUrl,
    bannerUrl: optionalUrl,
    accentColor: hexColor,
};

const createStoreSchema = z.object({
    ...brandingFields,
    tier: z.enum(['STARTER', 'PREMIUM_BRAND', 'LUXURY_EXCLUSIVE', 'ENTERPRISE']).optional(),
    ownerEmail: z.email('Enter the owner’s email address.').transform((e) => e.trim().toLowerCase()),
    ownerName: z.string().trim().min(2).max(80).optional(),
});

const updateStoreSchema = z.object({
    ...brandingFields,
    name: brandingFields.name.optional(),
    tier: z.enum(['STARTER', 'PREMIUM_BRAND', 'LUXURY_EXCLUSIVE', 'ENTERPRISE']).optional(),
    status: z.enum(['ACTIVE', 'PENDING_APPROVAL', 'SUSPENDED']).optional(),
});

export async function getStore(req: AuthRequest, res: Response) {
    const user = req.user!;
    let stores;
    if (user.role === 'SUPER_ADMIN') {
        stores = await Store.find(isDemoSuperAdmin(user) ? DEMO_STORE_QUERY : {}).sort({ createdAt: -1 });
    } else {
        const storeId = await ownerStoreId(user);
        stores = storeId ? await Store.find({ _id: storeId }) : [];
    }
    const metrics = await computeStoreMetrics(stores.map((s) => s._id.toString()));
    res.json({ stores: stores.map((s) => serializeStore(s, metrics.get(s._id.toString()))) });
}

/**
 * Super admin: create a store for an owner. If the owner has no account yet,
 * one is created with a temporary password that is emailed and returned once
 * so the admin can hand it over.
 */
export async function createStore(req: AuthRequest, res: Response) {
    const body = parseBody(createStoreSchema, req.body);
    const isDemoActor = Boolean(req.user!.isDemo);

    let owner = await AdminUser.findOne({ email: body.ownerEmail });
    let ownerCredentials: { email: string; temporaryPassword: string } | undefined;

    if (owner && owner.role !== 'STORE_OWNER') {
        throw badRequest('That email belongs to a super admin. Use a store owner account.');
    }
    if (owner && isDemoActor && !owner.demoSandbox) {
        throw forbidden('The demo admin can only create stores for new owner emails.');
    }
    if (owner && (await ownerStoreId(owner))) {
        throw conflict('This owner already manages a store.');
    }
    if (await Store.exists({ ownerEmail: body.ownerEmail })) {
        throw conflict('A store already exists for this owner email.');
    }

    if (!owner) {
        const temporaryPassword = generateTempPassword();
        owner = await AdminUser.create({
            email: body.ownerEmail,
            name: body.ownerName || body.ownerEmail.split('@')[0],
            password: await hashPassword(temporaryPassword),
            role: 'STORE_OWNER',
            isEmailVerified: true,
            demoSandbox: isDemoActor,
        });
        ownerCredentials = { email: owner.email, temporaryPassword };
    }

    const store = await Store.create({
        name: body.name,
        slug: await uniqueSlug(Store, body.name),
        description: body.description || '',
        category: body.category || 'Lifestyle',
        tier: body.tier || 'STARTER',
        logoUrl: body.logoUrl || undefined,
        bannerUrl: body.bannerUrl || undefined,
        accentColor: body.accentColor,
        status: 'ACTIVE',
        currency: 'INR',
        ownerId: owner._id.toString(),
        ownerName: owner.name,
        ownerEmail: owner.email,
        gatingConfig: { requireInvitation: true, allowedEmailDomains: [], autoApproveWhitelist: false },
        demoSandbox: isDemoActor,
    });

    owner.assignedStoreId = store._id.toString();
    await owner.save();

    let emailSent = false;
    if (ownerCredentials && !isDemoActor) {
        emailSent = await sendStoreOwnerCredentialsEmail({
            recipientEmail: owner.email,
            recipientName: owner.name,
            temporaryPassword: ownerCredentials.temporaryPassword,
            storeName: store.name,
        });
    }

    logAudit('STORE_CREATED', store._id.toString(), req.user!.role, { ownerEmail: owner.email, name: store.name });
    res.status(201).json({
        message: 'Store created.',
        store: serializeStore(store),
        storeId: store._id,
        ownerCredentials,
        emailSent,
    });
}

export async function updateStore(req: AuthRequest, res: Response) {
    const storeId = assertObjectId(req.params.storeId, 'store id');
    const body = parseBody(updateStoreSchema, req.body);
    const user = req.user!;

    const store = await Store.findById(storeId);
    if (!store) throw notFound('Store not found.');
    await assertStoreAccess(user, storeId);

    if (user.role !== 'SUPER_ADMIN' && (body.status !== undefined || body.tier !== undefined)) {
        throw forbidden('Only a super admin can change a store’s status or plan.');
    }
    if (store.isDemo && body.status && body.status !== 'ACTIVE') {
        throw forbidden('Demo stores stay active so every visitor can try the shopper portal.');
    }

    if (body.name !== undefined) store.name = body.name;
    if (body.description !== undefined) store.description = body.description;
    if (body.category !== undefined) store.category = body.category;
    if (body.logoUrl !== undefined) store.logoUrl = body.logoUrl;
    if (body.bannerUrl !== undefined) store.bannerUrl = body.bannerUrl;
    if (body.accentColor !== undefined) store.accentColor = body.accentColor;
    if (body.tier !== undefined) store.tier = body.tier;
    if (body.status !== undefined) store.status = body.status;
    await store.save();

    if (body.name !== undefined) {
        await Product.updateMany({ storeId }, { $set: { storeName: store.name } });
    }

    logAudit('STORE_UPDATED', storeId, user.role, { fields: Object.keys(body) });
    const metrics = await computeStoreMetrics([storeId]);
    res.json({ message: 'Store updated.', store: serializeStore(store, metrics.get(storeId)) });
}

/** Super admin only: removes the store, its catalogue and orders, and revokes customer access to it. */
export async function deleteStore(req: AuthRequest, res: Response) {
    const storeId = assertObjectId(req.params.storeId, 'store id');
    if (req.user!.role !== 'SUPER_ADMIN') throw forbidden('Only a super admin can delete a store.');

    const store = await Store.findById(storeId);
    if (!store) throw notFound('Store not found.');
    await assertStoreAccess(req.user!, storeId);
    if (store.isDemo) throw forbidden('Demo stores cannot be deleted. They reset automatically every day.');

    await Promise.all([
        Product.deleteMany({ storeId }),
        Order.deleteMany({ storeId }),
        ClientUser.updateMany({ accessibleStoresId: storeId }, { $pull: { accessibleStoresId: storeId } }),
        AdminUser.updateMany({ assignedStoreId: storeId }, { $unset: { assignedStoreId: 1 } }),
    ]);
    await store.deleteOne();

    logAudit('STORE_DELETED', storeId, req.user!.role, { name: store.name });
    res.json({ message: 'Store deleted.' });
}
