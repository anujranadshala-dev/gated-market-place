/**
 * Seeds (or re-seeds) the public demo data.
 *
 *   npm run seed            # uses MONGO_DB from backend/.env
 *
 * Only demo documents are touched: accounts and stores flagged `isDemo` or
 * `demoSandbox`, and products/orders inside demo stores. Real data is kept.
 */
import '../utils/config.js'; // loads backend/.env before anything reads it
import mongoose from 'mongoose';
import connectDB from '../db.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, resetDemoData } from '../seed/demoData.js';

async function main() {
    await connectDB();
    const summary = await resetDemoData();

    console.log('\nDemo data ready:', summary);
    console.log(`\nAll demo accounts use the password: ${DEMO_PASSWORD}`);
    console.log(`  Super admin  (admin portal):  ${DEMO_ACCOUNTS.superAdmin.email}`);
    for (const owner of Object.values(DEMO_ACCOUNTS.owners)) {
        console.log(`  Store owner  (admin portal):  ${owner.email}`);
    }
    for (const shopper of Object.values(DEMO_ACCOUNTS.shoppers)) {
        console.log(`  Shopper      (client portal): ${shopper.username}  — ${shopper.tier.replace('_', ' ')}`);
    }
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
