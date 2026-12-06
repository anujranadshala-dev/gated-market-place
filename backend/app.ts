import express, { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import mongoSanitize from 'express-mongo-sanitize';
import { rateLimit } from 'express-rate-limit';
import connectDB from './db.js';
import adminClientRoutes from './routes/adminClientRoutes.js';
import { razorpayWebhook } from './controllers/clientPayment.js';
import clientRoutes from './routes/clientRoutes.js';
import adminRoutes from './routes/route.js';
import { config, isTest } from './utils/config.js';
import { asyncHandler, HttpError } from './utils/http.js';

const app = express();

// Vercel (and most hosts) sit behind a proxy: trust it so rate limits use the real client IP.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
    cors({
        origin: config.corsOrigins,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
        credentials: true,
    }),
);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(
    express.json({
        limit: '50kb',
        // Webhook signatures are computed over the exact bytes Razorpay sent.
        verify: (req, _res, buf) => {
            if ((req as Request).originalUrl?.startsWith('/api/payments/razorpay/webhook')) (req as Request & { rawBody?: Buffer }).rawBody = buf;
        },
    }),
);
app.use(cookieParser());
app.use(mongoSanitize());

app.get('/health', (_req, res) => {
    res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'idle' });
});

app.get('/', (_req, res) => {
    res.json({ name: 'GatedPulse API', status: 'ok', health: '/health', meta: '/api/meta' });
});

app.use(
    '/api',
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: isTest ? 10_000 : 600,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { message: 'Too many requests. Please slow down and try again shortly.' },
    }),
);

// Serverless-friendly: connect lazily and re-use the connection between invocations.
app.use('/api', async (_req, _res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        next(new HttpError(503, 'The database is unavailable right now. Please try again in a moment.', error instanceof Error ? error.message : undefined));
    }
});

app.post('/api/payments/razorpay/webhook', asyncHandler(razorpayWebhook));
app.use('/api/admin', adminClientRoutes);
app.use('/api/client', clientRoutes);
app.use('/api', adminRoutes);

app.use('/api', (req, res) => {
    res.status(404).json({ message: `No API route for ${req.method} ${req.originalUrl}.` });
});

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    let status = 500;
    let message = 'Something went wrong on our side. Please try again.';
    let details: unknown;

    const e = err as { code?: unknown; status?: number; type?: string; name?: string; message?: string; keyValue?: Record<string, unknown> };

    if (err instanceof HttpError) {
        status = err.status;
        message = err.message;
        details = status < 500 ? err.details : undefined;
    } else if (e?.code === 'EBADCSRFTOKEN') {
        status = 403;
        message = 'Your security token expired. Please retry.';
    } else if (e?.code === 11000) {
        status = 409;
        const field = Object.keys(e.keyValue || {})[0]?.split('.').pop();
        message = field ? `That ${field} is already in use.` : 'That record already exists.';
    } else if (e?.name === 'ValidationError' || e?.name === 'CastError') {
        status = 400;
        message = e.message || 'Invalid data.';
    } else if (e?.type === 'entity.parse.failed') {
        status = 400;
        message = 'The request body is not valid JSON.';
    } else if (e?.type === 'entity.too.large') {
        status = 413;
        message = 'The request is too large.';
    }

    if (status >= 500 && !isTest) {
        console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
    }

    res.status(status).json(details !== undefined ? { message, details } : { message });
});

export default app;
