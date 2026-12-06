import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
    addClientAddress,
    changeClientPassword,
    clientLogin,
    clientLogout,
    deleteClientAddress,
    getClientMe,
    refreshClientToken,
    setDefaultClientAddress,
    updateClientAddress,
    updateClientProfile,
} from '../controllers/clientAuth.js';
import { cancelClientOrder, createClientOrder, getClientOrders, quoteClientOrder } from '../controllers/clientOrder.js';
import { abandonRazorpayCheckout, verifyRazorpayPayment } from '../controllers/clientPayment.js';
import { getClientProducts, getClientStores } from '../controllers/clientStore.js';
import { clientProtect } from '../middleware/clientAuth.js';
import { isTest } from '../utils/config.js';
import { asyncHandler as h } from '../utils/http.js';

const router = Router();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: isTest ? 1000 : 20,
    skipSuccessfulRequests: true,
    message: { message: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.' },
    standardHeaders: 'draft-7',
    legacyHeaders: false,
});

// Public
router.post('/login', loginLimiter, h(clientLogin));
router.post('/logout', h(clientLogout));
router.post('/refresh', h(refreshClientToken));

// Account
router.get('/me', clientProtect, h(getClientMe));
router.put('/profile', clientProtect, h(updateClientProfile));
router.put('/password', clientProtect, h(changeClientPassword));
router.post('/addresses', clientProtect, h(addClientAddress));
router.put('/addresses/:id', clientProtect, h(updateClientAddress));
router.delete('/addresses/:id', clientProtect, h(deleteClientAddress));
router.put('/addresses/:id/default', clientProtect, h(setDefaultClientAddress));

// Shopping
router.get('/stores', clientProtect, h(getClientStores));
router.get('/products', clientProtect, h(getClientProducts));
router.get('/orders', clientProtect, h(getClientOrders));
router.post('/orders/quote', clientProtect, h(quoteClientOrder));
router.post('/orders', clientProtect, h(createClientOrder));
router.post('/orders/:orderId/cancel', clientProtect, h(cancelClientOrder));

// Online payments (Razorpay)
router.post('/payments/razorpay/verify', clientProtect, h(verifyRazorpayPayment));
router.post('/payments/razorpay/cancel', clientProtect, h(abandonRazorpayCheckout));

export default router;
