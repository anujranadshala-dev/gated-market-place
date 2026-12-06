import { Router } from 'express';
import {
    createClientUser,
    deleteClientUser,
    getAllUsers,
    getClientUsers,
    resetClientPassword,
    updateClientUser,
} from '../controllers/adminClientManagement.js';
import { authorize, protect } from '../middleware/auth.js';
import { asyncHandler as h } from '../utils/http.js';
import { csrfProtection } from './route.js';

const router = Router();

router.use(protect);

// Customer accounts. Store owners only ever see and change members of their own store.
router.get('/clients', authorize('STORE_OWNER'), h(getClientUsers));
router.post('/clients', authorize('STORE_OWNER'), csrfProtection, h(createClientUser));
router.put('/clients/:clientUserId', authorize('STORE_OWNER'), csrfProtection, h(updateClientUser));
router.post('/clients/:clientUserId/reset-password', authorize('STORE_OWNER'), csrfProtection, h(resetClientPassword));
router.delete('/clients/:clientUserId', authorize('STORE_OWNER'), csrfProtection, h(deleteClientUser));

// Every account on the platform (super admin only).
router.get('/users', authorize('SUPER_ADMIN'), h(getAllUsers));

export default router;
