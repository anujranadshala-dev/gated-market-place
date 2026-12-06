import mongoose, { Document, Schema } from 'mongoose';

export type StoreStatus = 'ACTIVE' | 'PENDING_APPROVAL' | 'SUSPENDED';
export type StoreTier = 'STARTER' | 'PREMIUM_BRAND' | 'LUXURY_EXCLUSIVE' | 'ENTERPRISE';

export interface IStoreMetrics {
    totalRevenue: number;
    totalOrders: number;
    activeProductsCount: number;
    invitedCustomersCount: number;
    averageOrderValue: number;
}

export interface IStore extends Document {
    name: string;
    slug: string;
    ownerId: string;
    ownerName: string;
    ownerEmail: string;
    description: string;
    category?: string;
    status: StoreStatus;
    tier: StoreTier;
    logoUrl: string;
    bannerUrl?: string;
    accentColor?: string;
    currency: string;
    gatingConfig: {
        requireInvitation: boolean;
        allowedEmailDomains: string[];
        minimumLoyaltyTier?: 'BRONZE' | 'SILVER' | 'GOLD' | 'VIP_BLACK';
        autoApproveWhitelist: boolean;
    };
    metrics: IStoreMetrics;
    isDemo?: boolean;
    demoSandbox?: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const storeSchema = new Schema<IStore>(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, unique: true },
        ownerId: { type: String, required: true },
        ownerName: String,
        ownerEmail: { type: String, required: true, unique: true, lowercase: true, trim: true },
        description: { type: String, default: '' },
        category: { type: String, default: 'Lifestyle' },
        status: { type: String, enum: ['ACTIVE', 'PENDING_APPROVAL', 'SUSPENDED'], default: 'ACTIVE' },
        tier: {
            type: String,
            enum: ['STARTER', 'PREMIUM_BRAND', 'LUXURY_EXCLUSIVE', 'ENTERPRISE'],
            default: 'STARTER',
        },
        logoUrl: String,
        bannerUrl: String,
        accentColor: String,
        currency: { type: String, default: 'INR' },
        gatingConfig: {
            requireInvitation: { type: Boolean, default: true },
            allowedEmailDomains: [String],
            minimumLoyaltyTier: { type: String, enum: ['BRONZE', 'SILVER', 'GOLD', 'VIP_BLACK'] },
            autoApproveWhitelist: { type: Boolean, default: false },
        },
        metrics: {
            totalRevenue: { type: Number, default: 0 },
            totalOrders: { type: Number, default: 0 },
            activeProductsCount: { type: Number, default: 0 },
            invitedCustomersCount: { type: Number, default: 0 },
            averageOrderValue: { type: Number, default: 0 },
        },
        isDemo: { type: Boolean, default: false, index: true },
        demoSandbox: { type: Boolean, default: false, index: true },
    },
    { timestamps: true },
);

export default mongoose.model<IStore>('Store', storeSchema);
