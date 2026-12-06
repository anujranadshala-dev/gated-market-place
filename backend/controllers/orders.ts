import { Response } from 'express';
import Order, { ORDER_STATUSES } from '../models/order.js';
import { AuthRequest } from '../middleware/auth.js';
import { transitionOrder, transitionSchema } from '../services/orders.js';
import { logAudit } from '../utils/audit.js';
import { assertObjectId, forbidden, notFound, parseBody } from '../utils/http.js';
import { assertStoreAccess, storeFilter } from '../utils/scope.js';
import { serializeOrder } from '../utils/serializers.js';

export async function getOrder(req: AuthRequest, res: Response) {
    const filter: Record<string, unknown> = await storeFilter(req.user!, req.query.storeId);
    const status = req.query.status;
    if (typeof status === 'string' && (ORDER_STATUSES as readonly string[]).includes(status)) {
        filter.status = status;
    }
    const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(500);
    res.json({ orders: orders.map(serializeOrder) });
}

/** PATCH /orders/:orderId/status — advance an order through fulfilment. */
export async function updateOrderStatus(req: AuthRequest, res: Response) {
    const orderId = assertObjectId(req.params.orderId, 'order id');
    const body = parseBody(transitionSchema, req.body);

    const order = await Order.findById(orderId);
    if (!order) throw notFound('Order not found.');
    await assertStoreAccess(req.user!, order.storeId);

    const updated = await transitionOrder(order, req.user!, body);
    logAudit('ORDER_STATUS_CHANGED', orderId, req.user!.role, { status: body.status, orderNumber: order.orderNumber });
    res.json({ message: `Order ${updated.orderNumber} is now ${updated.status.replace(/_/g, ' ')}.`, order: serializeOrder(updated) });
}

export async function deleteOrder(req: AuthRequest, res: Response) {
    const orderId = assertObjectId(req.params.orderId, 'order id');
    if (req.user!.role !== 'SUPER_ADMIN') throw forbidden('Only a super admin can delete orders. Cancel it instead.');
    if (req.user!.isDemo) throw forbidden('Orders cannot be deleted in the demo. Cancel it instead.');

    const order = await Order.findById(orderId);
    if (!order) throw notFound('Order not found.');
    await order.deleteOne();

    logAudit('ORDER_DELETED', orderId, req.user!.role, { orderNumber: order.orderNumber });
    res.json({ message: 'Order deleted.' });
}
