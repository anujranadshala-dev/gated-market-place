/**
 * Zero-setup local API: starts an in-memory MongoDB, seeds the demo data and
 * serves the API on http://localhost:5000. Nothing touches a real database
 * and no emails are sent.
 *
 *   npm run dev:demo
 */
import { MongoMemoryServer } from 'mongodb-memory-server';

async function main() {
    const mongo = await MongoMemoryServer.create();

    // Set before the app loads so values from backend/.env cannot override them.
    Object.assign(process.env, {
        MONGO_DB: mongo.getUri('gatedpulse-demo'),
        JWT_SECRET: process.env.JWT_SECRET || 'local-demo-secret-change-me-0123456789',
        DEMO_MODE: 'true',
        ALLOW_PUBLIC_REGISTRATION: 'true',
        CLIENT_PORTAL_URL: 'http://localhost:3001',
        ADMIN_PORTAL_URL: 'http://localhost:3000',
        COOKIE_SAMESITE: 'lax',
        SMTP_USER: '',
        SMTP_PASS: '',
    });

    const { default: connectDB } = await import('../db.js');
    const { resetDemoData, DEMO_PASSWORD } = await import('../seed/demoData.js');
    await connectDB();
    console.log('Seeded demo data:', await resetDemoData());
    console.log(`Demo password for every account: ${DEMO_PASSWORD}`);

    await import('../index.js');

    const stop = async () => {
        await mongo.stop();
        process.exit(0);
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
