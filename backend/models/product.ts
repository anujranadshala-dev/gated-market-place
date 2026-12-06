import mongoose, { Document, Schema } from 'mongoose';
import { ProductTier } from '../utils/tiers.js';

export interface IProductInventory {
    stockQuantity: number;
    lowStockThreshold: number;
    sku: string;
    barcode?: string;
    weightKg?: number;
}

export type ProductStatus = 'ACTIVE' | 'DRAFT' | 'OUT_OF_STOCK' | 'ARCHIVED';

export interface IProduct extends Document {
    storeId: string;
    storeName?: string;
    name: string;
    slug: string;
    description: string;
    category: string;
    price: number;
    compareAtPrice?: number;
    costPrice?: number;
    inventory: IProductInventory;
    status: ProductStatus;
    gatedTier: ProductTier;
    images: string[];
    tags: string[];
    isFeatured: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const productInventorySchema = new Schema<IProductInventory>(
    {
        stockQuantity: { type: Number, required: true, min: 0 },
        lowStockThreshold: { type: Number, required: true, min: 0, default: 5 },
        sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
        barcode: String,
        weightKg: Number,
    },
    { _id: false },
);

const productSchema = new Schema<IProduct>(
    {
        storeId: { type: String, required: true, index: true },
        storeName: String,
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, unique: true },
        description: { type: String, default: '' },
        category: { type: String, default: 'General' },
        price: { type: Number, required: true, min: 0 },
        compareAtPrice: Number,
        costPrice: Number,
        inventory: productInventorySchema,
        status: { type: String, enum: ['ACTIVE', 'DRAFT', 'OUT_OF_STOCK', 'ARCHIVED'], default: 'ACTIVE' },
        gatedTier: {
            type: String,
            enum: ['PUBLIC_MEMBER', 'SILVER', 'GOLD', 'VIP_BLACK', 'INVITATION_ONLY'],
            default: 'PUBLIC_MEMBER',
        },
        images: [String],
        tags: [String],
        isFeatured: { type: Boolean, default: false },
    },
    { timestamps: true },
);

export default mongoose.model<IProduct>('Product', productSchema);
