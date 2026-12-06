import { Response } from 'express';
import { z } from 'zod';
import AdminUser from '../models/AdminUser.js';
import ClientUser, { IClientUser } from '../models/clientUser.js';
import Store from '../models/store.js';
import { AuthRequest } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { sendClientCredentialsEmail } from '../utils/email.js';
import { assertObjectId, badRequest, conflict, forbidden, notFound, parseBody } from '../utils/http.js';
import { generateTempPassword, hashPassword } from '../utils/password.js';
import { assertStoreAccess, isDemoSuperAdmin, ownerStoreId, requireOwnerStore, storeFilter } from '../utils/scope.js';
import { serializeAdmin, serializeClientForAdmin } from '../utils/serializers.js';
import { CUSTOMER_TIERS } from '../utils/tiers.js';

const inviteSchema = z.object({
    email: z.email('Enter a valid email address.').transform((e) => e.trim().toLowerCase()),
    fullName: z.string().trim().min(2, 'Enter the customer’s name.').max(80),
    username: z
        .string()
        .trim()
        .toLowerCase()
        .min(3, 'Username must be at least 3 characters.')
        .max(30)
        .regex(/^[a-z0-9._-]+$/, 'Use letters, numbers, dots, dashes or underscores.')
        .optional()
        .or(z.literal('').transform(() => undefined)),
    assignedTier: z.enum(CUSTOMER_TIERS).optional(),
    storeId: z.string().optional(),
});

const updateSchema = z.object({
    fullName: z.string().trim().min(2).max(80).optional(),
    assignedTier: z.enum(CUSTOMER_TIERS).optional(),
    status: z.enum(['Active', 'Revoked']).optional(),
});

async function availableUsername(seed: string): Promise<string> {
    const base = seed.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 24) || 'member';
    if (!(await ClientUser.exists({ username: base }))) return base;
    for (let i = 0; i < 20; i++) {
        const candidate = `${base}${Math.floor(10 + Math.random() * 990)}`;
        if (!(await ClientUser.exists({ username: candidate }))) return candidate;
    }
    return `${base}${Date.now().toString(36)}`;
}

/** Loads a customer and checks the signed-in admin may manage them. */
async function loadManagedClient(req: AuthRequest): Promise<{ client: IClientUser; storeId: string | null }> {
    const id = assertObjectId(req.params.clientUserId, 'customer id');
    const client = await ClientUser.findById(id).select('+password');
    if (!client) throw notFound('Customer not found.');

    if (req.user!.role === 'SUPER_ADMIN') {
        if (isDemoSuperAdmin(req.user!) && !client.isDemo && !client.demoSandbox) {
            throw forbidden('The demo admin can only manage demo customers.');
        }
        return { client, storeId: null };
    }

    const storeId = await ownerStoreId(req.user!);
    if (!storeId || !client.accessibleStoresId.includes(storeId)) {
        throw forbidden('This customer is not a member of your store.');
    }
    return { client, storeId };
}

export async function getClientUsers(req: AuthRequest, res: Response) {
    const { storeId } = await storeFilter(req.user!, req.query.storeId);
    const clients = await ClientUser.find(storeId ? { accessibleStoresId: storeId } : {}).sort({ createdAt: -1 });
    res.json({ clientUsers: clients.map(serializeClientForAdmin) });
}

/**
 * Invites a customer to a store. New customers get a username and temporary
 * password (emailed when SMTP is configured, and returned once so the owner can
 * share it). An existing customer is simply granted access to this store too.
 */
export async function createClientUser(req: AuthRequest, res: Response) {
    const body = parseBody(inviteSchema, req.body);
    const user = req.user!;

    let storeId: string;
    if (user.role === 'SUPER_ADMIN') {
        if (!body.storeId) throw badRequest('Choose which store the customer is invited to.');
        storeId = assertObjectId(body.storeId, 'store id');
        await assertStoreAccess(user, storeId);
    } else {
        storeId = await requireOwnerStore(user);
    }

    const store = await Store.findById(storeId);
    if (!store) throw notFound('Store not found.');

    const existing = await ClientUser.findOne({ email: body.email });
    if (existing) {
        if (existing.accessibleStoresId.includes(storeId)) {
            throw conflict(`${body.email} is already a member of ${store.name}.`);
        }
        existing.accessibleStoresId.push(storeId);
        await existing.save();
        logAudit('CLIENT_STORE_ACCESS_GRANTED', existing._id.toString(), user.role, { storeId });
        return res.status(200).json({
            message: `${existing.fullName} already had an account and now has access to ${store.name}.`,
            clientUser: serializeClientForAdmin(existing),
            existingAccount: true,
            emailSent: false,
        });
    }

    if (body.username && (await ClientUser.exists({ username: body.username }))) {
        throw conflict(`The username "${body.username}" is taken.`);
    }

    const temporaryPassword = generateTempPassword();
    const client = await ClientUser.create({
        username: body.username || (await availableUsername(body.fullName)),
        email: body.email,
        fullName: body.fullName,
        password: await hashPassword(temporaryPassword),
        accessibleStoresId: [storeId],
        assignedTier: body.assignedTier || 'BRONZE',
        status: 'Pending First Login',
        demoSandbox: Boolean(user.isDemo),
    });

    // Demo users invite made-up addresses, so no real email is sent for them.
    const emailSent = !user.isDemo && await sendClientCredentialsEmail({
        recipientEmail: client.email,
        recipientName: client.fullName,
        username: client.username,
        temporaryPassword,
        storeName: store.name,
        ownerEmail: store.ownerEmail,
        tier: client.assignedTier,
    });

    logAudit('CLIENT_USER_CREATED', client._id.toString(), user.role, { storeId, email: client.email });
    res.status(201).json({
        message: `Invitation created for ${client.fullName}.`,
        clientUser: serializeClientForAdmin(client),
        credentials: { username: client.username, temporaryPassword },
        emailSent,
    });
}

export async function updateClientUser(req: AuthRequest, res: Response) {
    const body = parseBody(updateSchema, req.body);
    const { client } = await loadManagedClient(req);
    if (client.isDemo && body.status === 'Revoked') throw forbidden('Demo shoppers cannot be revoked.');

    if (body.fullName !== undefined) client.fullName = body.fullName;
    if (body.assignedTier !== undefined) client.assignedTier = body.assignedTier;
    if (body.status !== undefined) {
        client.status = body.status === 'Revoked' ? 'Revoked' : client.passwordLastChangedAt ? 'Active' : 'Pending First Login';
    }
    await client.save();

    logAudit('CLIENT_USER_UPDATED', client._id.toString(), req.user!.role, { fields: Object.keys(body) });
    res.json({ message: 'Customer updated.', clientUser: serializeClientForAdmin(client) });
}

export async function resetClientPassword(req: AuthRequest, res: Response) {
    const { client, storeId } = await loadManagedClient(req);
    if (client.isDemo) throw forbidden('Demo shopper passwords cannot be reset.');

    const temporaryPassword = generateTempPassword();
    client.password = await hashPassword(temporaryPassword);
    client.passwordLastChangedAt = undefined;
    if (client.status !== 'Revoked') client.status = 'Pending First Login';
    await client.save();

    const store = await Store.findById(storeId || client.accessibleStoresId[0]).select('name ownerEmail');
    const emailSent = !req.user!.isDemo && await sendClientCredentialsEmail({
        recipientEmail: client.email,
        recipientName: client.fullName,
        username: client.username,
        temporaryPassword,
        storeName: store?.name || 'GatedPulse',
        ownerEmail: store?.ownerEmail,
        tier: client.assignedTier,
    });

    logAudit('CLIENT_PASSWORD_RESET', client._id.toString(), req.user!.role, {});
    res.json({
        message: 'A new temporary password was generated.',
        credentials: { username: client.username, temporaryPassword },
        emailSent,
    });
}

/**
 * Store owner: removes the customer from their store (the account is deleted
 * once it has no stores left). Super admin: deletes the account.
 */
export async function deleteClientUser(req: AuthRequest, res: Response) {
    const { client, storeId } = await loadManagedClient(req);
    if (client.isDemo) throw forbidden('Demo shoppers cannot be removed.');

    if (storeId) {
        client.accessibleStoresId = client.accessibleStoresId.filter((id) => id !== storeId);
        if (client.accessibleStoresId.length > 0) {
            await client.save();
            logAudit('CLIENT_STORE_ACCESS_REMOVED', client._id.toString(), req.user!.role, { storeId });
            return res.json({ message: `${client.fullName} no longer has access to your store.` });
        }
    }

    await client.deleteOne();
    logAudit('CLIENT_USER_DELETED', client._id.toString(), req.user!.role, { email: client.email });
    res.json({ message: `${client.fullName}'s account was removed.` });
}

/** Super admin: every account on the platform. */
export async function getAllUsers(req: AuthRequest, res: Response) {
    const scope = isDemoSuperAdmin(req.user!) ? { $or: [{ isDemo: true }, { demoSandbox: true }] } : {};
    const [admins, clients] = await Promise.all([
        AdminUser.find(scope).sort({ createdAt: -1 }),
        ClientUser.find(scope).sort({ createdAt: -1 }),
    ]);
    res.json({
        admins: admins.map(serializeAdmin),
        clients: clients.map(serializeClientForAdmin),
    });
}
