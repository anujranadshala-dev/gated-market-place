import { beforeAll, describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import AdminUser from '../models/AdminUser.js';
import ClientUser from '../models/clientUser.js';
import { resetDemoData } from '../seed/demoData.js';
import { adminAgent, agent, demo, shopperAgent } from './helpers.js';

beforeAll(async () => {
    await resetDemoData();
});

describe('platform meta', () => {
    it('advertises demo accounts once the demo is seeded', async () => {
        const res = await agent().get('/api/meta');
        expect(res.status).toBe(200);
        expect(res.body.demoMode).toBe(true);
        expect(res.body.demoAccounts.superAdmin).toBe(demo.superAdmin.email);
    });

    it('answers unknown API routes with JSON 404', async () => {
        const res = await agent().get('/api/does-not-exist');
        expect(res.status).toBe(404);
        expect(res.body.message).toMatch(/No API route/);
    });
});

describe('admin authentication', () => {
    it('signs in with valid credentials and returns the profile', async () => {
        const admin = await adminAgent(demo.superAdmin.email);
        expect(admin.user.role).toBe('SUPER_ADMIN');
        const me = await admin.get('/api/me');
        expect(me.status).toBe(200);
        expect(me.body.user.email).toBe(demo.superAdmin.email);
    });

    it('rejects a wrong password with a generic message', async () => {
        const res = await agent().post('/api/login').send({ email: demo.superAdmin.email, password: 'nope' });
        expect(res.status).toBe(401);
        expect(res.body.message).toBe('Incorrect email or password.');
    });

    it('validates input before touching the database', async () => {
        const res = await agent().post('/api/login').send({ email: 'not-an-email', password: 'x' });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/valid email/);
    });

    it('public sign-up always creates a store owner, even if SUPER_ADMIN is requested', async () => {
        const res = await agent()
            .post('/api/register')
            .send({ name: 'Mallory', email: 'mallory@example.com', password: 'longpassword1', role: 'SUPER_ADMIN' });
        expect(res.status).toBe(201);
        const created = await AdminUser.findOne({ email: 'mallory@example.com' });
        expect(created?.role).toBe('STORE_OWNER');
    });

    it('locks a real account after five failed attempts', async () => {
        await agent().post('/api/register').send({ name: 'Locky', email: 'locky@example.com', password: 'longpassword1' });
        for (let i = 0; i < 5; i++) {
            await agent().post('/api/login').send({ email: 'locky@example.com', password: 'wrong-password' });
        }
        const res = await agent().post('/api/login').send({ email: 'locky@example.com', password: 'longpassword1' });
        expect(res.status).toBe(403);
        expect(res.body.message).toMatch(/Too many failed attempts/);
    });

    it('does not accept a refresh token as an access token', async () => {
        const user = await AdminUser.findOne({ email: demo.superAdmin.email });
        const refresh = jwt.sign({ userId: user!._id.toString(), type: 'admin_refresh' }, process.env.JWT_SECRET!);
        const res = await agent().get('/api/me').set('Cookie', `token=${refresh}`);
        expect(res.status).toBe(401);
    });

    it('issues a fresh session from the refresh cookie', async () => {
        const admin = await adminAgent(demo.owners.maison.email);
        const res = await admin.agent.post('/api/refresh');
        expect(res.status).toBe(200);
        expect(res.body.user.role).toBe('STORE_OWNER');
    });

    it('requires a CSRF token for admin writes', async () => {
        const admin = await adminAgent(demo.owners.maison.email);
        const res = await admin.agent.post('/api/products').send({ name: 'No token', price: 10, stockQuantity: 1 });
        expect(res.status).toBe(403);
    });

    it('protects demo accounts from password changes', async () => {
        const admin = await adminAgent(demo.superAdmin.email);
        const res = await admin.put('/api/me/password', { currentPassword: 'Demo@1234', newPassword: 'something-new-1' });
        expect(res.status).toBe(403);
    });
});

describe('shopper authentication', () => {
    it('signs in with username or email', async () => {
        const byName = await shopperAgent('aanya');
        expect(byName.user.tier).toBe('BRONZE');
        const byEmail = await shopperAgent(demo.shoppers.gold.email.toUpperCase());
        expect(byEmail.user.tier).toBe('GOLD');
    });

    it('blocks revoked shoppers at login and on existing sessions', async () => {
        const shopper = await shopperAgent('rohan');
        await ClientUser.updateOne({ username: 'rohan' }, { status: 'Revoked' });

        const me = await shopper.agent.get('/api/client/me');
        expect(me.status).toBe(403);
        const login = await agent().post('/api/client/login').send({ usernameOrEmail: 'rohan', password: 'Demo@1234' });
        expect(login.status).toBe(403);

        await ClientUser.updateOne({ username: 'rohan' }, { status: 'Active' });
    });

    it('keeps admin and shopper sessions separate', async () => {
        const shopper = await shopperAgent('meera');
        const res = await shopper.agent.get('/api/me');
        expect(res.status).toBe(401);
    });
});
