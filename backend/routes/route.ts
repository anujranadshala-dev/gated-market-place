import { Request, Response, Router } from 'express';
import csrf from 'csurf';
import { rateLimit } from 'express-rate-limit';
import {
    changeAdminPassword,
    changeOwnPassword,
    createAdminUser,
    getMe,
    loginAdminUser,
    logoutAdminUser,
    refreshAdminToken,
    resendVerificationEmail,
    updateMe,
    verifyEmail,
} from '../controllers/AdminAuth.js';
import { getAnalytics } from '../controllers/analytics.js';
import { deleteOrder, getOrder, updateOrderStatus } from '../controllers/orders.js';
import { createProduct, deleteProduct, getProduct, updateProduct } from '../controllers/products.js';
import { createStore, deleteStore, getStore, updateStore } from '../controllers/store.js';
import { authorize, AuthRequest, protect } from '../middleware/auth.js';
import AdminUser from '../models/AdminUser.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, resetDemoData } from '../seed/demoData.js';
import { config, getCookieOptions, isTest } from '../utils/config.js';
import { testSmtpConnection } from '../utils/email.js';
import { asyncHandler as h, forbidden, HttpError } from '../utils/http.js';
import { razorpaySettings } from '../utils/razorpay.js';
import { expireStaleRazorpayPayments } from '../services/payments.js';

/** What the shop needs to open Razorpay Checkout. The key id is public by design; the secret never leaves the server. */
function razorpayPublic() {
    const settings = razorpaySettings();
    return settings ? { keyId: settings.keyId, testMode: settings.testMode } : null;
}

const router = Router();

export const csrfProtection = csrf({ cookie: { ...getCookieOptions(), key: '_csrf' } });

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: isTest ? 1000 : 20,
    skipSuccessfulRequests: true,
    message: { message: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.' },
    standardHeaders: 'draft-7',
    legacyHeaders: false,
});

const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: isTest ? 1000 : 5,
    message: { message: 'Too many sign-up attempts. Please try again in an hour.' },
    standardHeaders: 'draft-7',
    legacyHeaders: false,
});

const superAdmin = [protect, authorize('SUPER_ADMIN')];
const staff = [protect, authorize('STORE_OWNER', 'SUPER_ADMIN')];

// ── Public ────────────────────────────────────────────────────────────────
router.get('/csrf-token', csrfProtection, (req: Request, res: Response) => {
    res.json({ csrfToken: req.csrfToken() });
});

/** Tells the portals which features are on and, in demo mode, which accounts to offer. */
router.get(
    '/meta',
    h(async (_req, res) => {
        const demoReady = config.demoMode && Boolean(await AdminUser.exists({ isDemo: true }));
        res.json({
            demoMode: demoReady,
            publicRegistration: config.allowPublicRegistration,
            payments: { razorpay: razorpayPublic() },
            demoAccounts: demoReady
                ? {
                      password: DEMO_PASSWORD,
                      superAdmin: DEMO_ACCOUNTS.superAdmin.email,
                      storeOwner: DEMO_ACCOUNTS.owners.maison.email,
                      shoppers: Object.values(DEMO_ACCOUNTS.shoppers).map((s) => ({ username: s.username, name: s.name, tier: s.tier })),
                  }
                : null,
        });
    }),
);

router.post('/login', loginLimiter, h(loginAdminUser));
router.post('/refresh', h(refreshAdminToken));
router.post('/logout', h(logoutAdminUser));
router.post('/verify-email', h(verifyEmail));
router.post('/resend-verification', registerLimiter, h(resendVerificationEmail));
router.post(
    '/register',
    registerLimiter,
    (_req, _res, next) => next(config.allowPublicRegistration ? undefined : forbidden('Public sign-up is turned off. Ask a super admin to create your store.')),
    h(createAdminUser),
);

/**
 * Rebuilds the demo data. Called daily by Vercel Cron (which sends
 * `Authorization: Bearer $CRON_SECRET`), or manually with the same header.
 */
router.get(
    '/demo/reset',
    h(async (req, res) => {
        if (!config.cronSecret || req.headers.authorization !== `Bearer ${config.cronSecret}`) {
            throw new HttpError(401, 'Unauthorized.');
        }
        // Release stock held by online checkouts that were never paid, then rebuild the demo.
        const expiredCheckouts = razorpaySettings() ? await expireStaleRazorpayPayments() : 0;
        const summary = await resetDemoData();
        res.json({ message: 'Demo data reset.', ...summary, expiredCheckouts });
    }),
);

// ── Signed-in admins ──────────────────────────────────────────────────────
router.get('/me', protect, h(getMe));
router.put('/me', protect, csrfProtection, h(updateMe));
router.put('/me/password', protect, csrfProtection, h(changeOwnPassword));

router.get('/analytics', ...staff, h(getAnalytics));

router.get('/stores', ...staff, h(getStore));
router.post('/stores', ...superAdmin, csrfProtection, h(createStore));
router.post('/create-store', ...superAdmin, csrfProtection, h(createStore)); // legacy path
router.put('/stores/:storeId', ...staff, csrfProtection, h(updateStore));
router.delete('/stores/:storeId', ...superAdmin, csrfProtection, h(deleteStore));

router.get('/products', ...staff, h(getProduct));
router.post('/products', ...staff, csrfProtection, h(createProduct));
router.post('/create-product', ...staff, csrfProtection, h(createProduct)); // legacy path
router.put('/products/:productId', ...staff, csrfProtection, h(updateProduct));
router.delete('/products/:productId', ...staff, csrfProtection, h(deleteProduct));

router.get('/orders', ...staff, h(getOrder));
router.patch('/orders/:orderId/status', ...staff, csrfProtection, h(updateOrderStatus));
router.delete('/orders/:orderId', ...superAdmin, csrfProtection, h(deleteOrder));

router.put('/admins/change-password', ...superAdmin, csrfProtection, h(changeAdminPassword));

router.get(
    '/diagnostics/smtp',
    ...superAdmin,
    h(async (req: AuthRequest, res) => {
        if (req.user!.isDemo) throw forbidden('Diagnostics are not available in the demo.');
        res.json(await testSmtpConnection());
    }),
);

export default router;
