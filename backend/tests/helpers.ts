import request from 'supertest';
import app from '../app.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../seed/demoData.js';

export type Agent = ReturnType<typeof request.agent>;

export function agent(): Agent {
    return request.agent(app);
}

/** Signs an admin in and returns an agent that also sends the CSRF header on writes. */
export async function adminAgent(email: string, password = DEMO_PASSWORD) {
    const a = agent();
    const login = await a.post('/api/login').send({ email, password });
    if (login.status !== 200) throw new Error(`admin login failed: ${login.status} ${JSON.stringify(login.body)}`);
    const { body } = await a.get('/api/csrf-token');
    const token: string = body.csrfToken;
    return {
        agent: a,
        user: login.body.user,
        get: (url: string) => a.get(url),
        post: (url: string, data: object = {}) => a.post(url).set('X-CSRF-Token', token).send(data),
        put: (url: string, data: object = {}) => a.put(url).set('X-CSRF-Token', token).send(data),
        patch: (url: string, data: object = {}) => a.patch(url).set('X-CSRF-Token', token).send(data),
        del: (url: string) => a.delete(url).set('X-CSRF-Token', token),
    };
}

export async function shopperAgent(usernameOrEmail: string, password = DEMO_PASSWORD) {
    const a = agent();
    const login = await a.post('/api/client/login').send({ usernameOrEmail, password });
    if (login.status !== 200) throw new Error(`shopper login failed: ${login.status} ${JSON.stringify(login.body)}`);
    return { agent: a, user: login.body.user };
}

export const demo = DEMO_ACCOUNTS;
