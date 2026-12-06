import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        setupFiles: ['tests/setup.ts'],
        // The suites share one in-memory MongoDB, so run them in a single worker.
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 120_000,
        env: {
            NODE_ENV: 'test',
            // Placeholder so dotenv never loads a real connection string; setup.ts swaps in the in-memory server.
            MONGO_DB: 'mongodb://127.0.0.1:1/placeholder',
            SMTP_USER: '',
            SMTP_PASS: '',
            JWT_SECRET: 'test-secret-do-not-use-in-production',
            ALLOW_PUBLIC_REGISTRATION: 'true',
            CRON_SECRET: 'test-cron-secret',
            // Online payments are off unless a test turns them on (against a fake Razorpay API).
            RAZORPAY_KEY_ID: '',
            RAZORPAY_KEY_SECRET: '',
            RAZORPAY_WEBHOOK_SECRET: '',
        },
    },
});
