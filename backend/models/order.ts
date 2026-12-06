import mongoose, { Document, Schema } from 'mongoose';
import { CustomerTier, CUSTOMER_TIERS } from '../utils/tiers.js';

export const ORDER_STATUSES = ['Pending', 'Packed', 'On the way', 'Out_for_Delivery', 'Delivered', 'Cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

interface ICustomer {
    id: string;
    name: string;
    email: string;
    phone?: string;
    tier?: CustomerTier;
}

export interface IShippingAddress {
    recipientName: string;
    street: string;
    suite?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    phone?: string;
}

export interface IOrderItem {
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    isGatedExclusive: boolean;
    imageUrl?: string;
}

export interface ILogistics {
    shippingNotes?: string;
    carrierName?: string;
    trackingNumber?: string;
    driverName?: string;
    driverPhone?: string;
    dispatchedAt?: Date;
    estimatedDeliveryDate?: Date;
    deliveredAt?: Date;
}

/** Online-payment details (Razorpay). Absent for cash on delivery. */
export interface IPaymentInfo {
    provider: 'RAZORPAY';
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    refundId?: string;
    paidAt?: Date;
    failureReason?: string;
    testMode?: boolean;
}

export interface IStatusEvent {
    status: OrderStatus;
    at: Date;
    note?: string;
    by?: string;
}

export interface IOrder extends Document {
    orderNumber: string;
    storeId: string;
    storeName: string;
    customer: ICustomer;
    shippingAddress: IShippingAddress;
    items: IOrderItem[];
    subtotal: number;
    shippingFee: number;
    taxAmount: number;
    discountAmount: number;
    discountPercent: number;
    totalAmount: number;
    currency: string;
    status: OrderStatus;
    paymentStatus: 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED';
    paymentMethod: string;
    payment?: IPaymentInfo;
    notes?: string;
    logistics: ILogistics;
    statusHistory: IStatusEvent[];
    packedAt?: Date;
    packedByUserId?: string;
    createdAt: Date;
    updatedAt: Date;
}

const customerSchema = new Schema<ICustomer>(
    {
        id: { type: String, required: true },
        name: { type: String, required: true },
        email: { type: String, required: true },
        phone: String,
        tier: { type: String, enum: CUSTOMER_TIERS },
    },
    { _id: false },
);

const shippingAddressSchema = new Schema<IShippingAddress>(
    {
        recipientName: { type: String, required: true },
        street: { type: String, required: true },
        suite: String,
        city: { type: String, required: true },
        state: { type: String, required: true },
        postalCode: { type: String, required: true },
        country: { type: String, required: true },
        phone: String,
    },
    { _id: false },
);

const orderItemSchema = new Schema<IOrderItem>(
    {
        productId: { type: String, required: true },
        productName: { type: String, required: true },
        sku: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true, min: 0 },
        totalPrice: { type: Number, required: true, min: 0 },
        isGatedExclusive: { type: Boolean, default: false },
        imageUrl: String,
    },
    { _id: false },
);

const logisticsSchema = new Schema<ILogistics>(
    {
        shippingNotes: String,
        carrierName: String,
        trackingNumber: String,
        driverName: String,
        driverPhone: String,
        dispatchedAt: Date,
        estimatedDeliveryDate: Date,
        deliveredAt: Date,
    },
    { _id: false },
);

const paymentInfoSchema = new Schema<IPaymentInfo>(
    {
        provider: { type: String, enum: ['RAZORPAY'], required: true },
        razorpayOrderId: { type: String, index: true },
        razorpayPaymentId: String,
        refundId: String,
        paidAt: Date,
        failureReason: String,
        testMode: Boolean,
    },
    { _id: false },
);

const statusEventSchema = new Schema<IStatusEvent>(
    {
        status: { type: String, enum: ORDER_STATUSES, required: true },
        at: { type: Date, required: true },
        note: String,
        by: String,
    },
    { _id: false },
);

const orderSchema = new Schema<IOrder>(
    {
        orderNumber: { type: String, required: true, unique: true },
        storeId: { type: String, required: true, index: true },
        storeName: String,
        customer: customerSchema,
        shippingAddress: shippingAddressSchema,
        items: [orderItemSchema],
        subtotal: { type: Number, required: true },
        shippingFee: { type: Number, default: 0 },
        taxAmount: { type: Number, default: 0 },
        discountAmount: { type: Number, default: 0 },
        discountPercent: { type: Number, default: 0 },
        totalAmount: { type: Number, required: true },
        currency: { type: String, default: 'INR' },
        status: { type: String, enum: ORDER_STATUSES, default: 'Pending', index: true },
        paymentStatus: { type: String, enum: ['PAID', 'PENDING', 'FAILED', 'REFUNDED'], default: 'PENDING' },
        paymentMethod: { type: String, default: 'CASH_ON_DELIVERY' },
        payment: { type: paymentInfoSchema, default: undefined },
        notes: String,
        logistics: { type: logisticsSchema, default: {} },
        statusHistory: { type: [statusEventSchema], default: [] },
        packedAt: Date,
        packedByUserId: String,
    },
    { timestamps: true },
);

orderSchema.index({ 'customer.id': 1, createdAt: -1 });

export default mongoose.model<IOrder>('Order', orderSchema);
