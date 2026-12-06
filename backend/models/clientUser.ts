import mongoose, { Document, Schema, Types } from 'mongoose';
import { CustomerTier, CUSTOMER_TIERS } from '../utils/tiers.js';

export interface IAddress {
    _id?: Types.ObjectId;
    label: string;
    isDefault: boolean;
    recipientName: string;
    street: string;
    apartment?: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
    phone?: string;
}

export type ClientStatus = 'Active' | 'Pending First Login' | 'Revoked' | 'Pending' | 'Accepted' | 'Password Changed';

export interface IClientUser extends Document {
    username: string;
    email: string;
    fullName: string;
    role: 'SHOP_USER';
    accessibleStoresId: string[];
    password?: string;
    passwordLastChangedAt?: Date;
    avatarUrl?: string;
    mobileNumber?: string;
    totalSpent: number;
    hasVipBlackSubscription: boolean;
    subscriptionPlan: 'NONE' | 'MONTHLY' | 'ANNUAL';
    subscriptionRenewsAt?: Date;
    assignedTier: CustomerTier;
    status: ClientStatus;
    address?: IAddress;
    savedAddresses: Types.DocumentArray<IAddress & Types.Subdocument>;
    lastLoginAt?: Date;
    isDemo?: boolean;
    demoSandbox?: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const addressSchema = new Schema<IAddress>(
    {
        label: { type: String, default: 'Home' },
        isDefault: { type: Boolean, default: false },
        recipientName: { type: String, required: true },
        street: { type: String, required: true },
        apartment: String,
        city: { type: String, required: true },
        state: { type: String, required: true },
        zipCode: { type: String, required: true },
        country: { type: String, required: true },
        phone: String,
    },
    { _id: true },
);

const clientUserSchema = new Schema<IClientUser>(
    {
        username: { type: String, required: true, unique: true, lowercase: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        fullName: { type: String, required: true, trim: true },
        role: { type: String, enum: ['SHOP_USER'], default: 'SHOP_USER' },
        accessibleStoresId: { type: [String], index: true },
        password: { type: String, required: true, select: false },
        passwordLastChangedAt: Date,
        avatarUrl: String,
        mobileNumber: String,
        totalSpent: { type: Number, default: 0 },
        hasVipBlackSubscription: { type: Boolean, default: false },
        subscriptionPlan: { type: String, enum: ['NONE', 'MONTHLY', 'ANNUAL'], default: 'NONE' },
        subscriptionRenewsAt: Date,
        assignedTier: { type: String, enum: CUSTOMER_TIERS, default: 'BRONZE' },
        status: {
            type: String,
            enum: ['Active', 'Pending', 'Accepted', 'Revoked', 'Pending First Login', 'Password Changed'],
            default: 'Pending First Login',
        },
        address: addressSchema,
        savedAddresses: [addressSchema],
        lastLoginAt: Date,
        isDemo: { type: Boolean, default: false, index: true },
        demoSandbox: { type: Boolean, default: false, index: true },
    },
    { timestamps: true },
);

export default mongoose.model<IClientUser>('ClientUser', clientUserSchema);
