import { Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import Product from '../models/product.js';
import Store from '../models/store.js';
import { AuthRequest } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { assertObjectId, badRequest, conflict, notFound, parseBody } from '../utils/http.js';
import { assertStoreAccess, requireOwnerStore, storeFilter } from '../utils/scope.js';
import { serializeProduct } from '../utils/serializers.js';
import { uniqueSlug } from '../utils/slug.js';

const money = z.coerce.number().min(0, 'Must be zero or more.').max(100_000_000);
const count = z.coerce.number().int('Must be a whole number.').min(0, 'Must be zero or more.').max(1_000_000);

const productFields = {
    name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
    description: z.string().trim().max(2000).optional(),
    category: z.string().trim().max(60).optional(),
    price: money,
    compareAtPrice: money.nullable().optional(),
    stockQuantity: count,
    lowStockThreshold: count.optional(),
    sku: z.string().trim().max(40).regex(/^[A-Za-z0-9-_]*$/, 'Use letters, numbers and dashes only.').optional(),
    gatedTier: z.enum(['PUBLIC_MEMBER', 'SILVER', 'GOLD', 'VIP_BLACK']).optional(),
    status: z.enum(['ACTIVE', 'DRAFT', 'OUT_OF_STOCK', 'ARCHIVED']).optional(),
    imageUrl: z.url('Enter a valid image URL.').or(z.literal('')).optional(),
    tags: z.array(z.string().trim().max(30)).max(10).optional(),
    isFeatured: z.boolean().optional(),
};

const createSchema = z.object({ ...productFields, storeId: z.string().optional() });
const updateSchema = z.object({
    ...productFields,
    name: productFields.name.optional(),
    price: money.optional(),
    stockQuantity: count.optional(),
});

async function generateSku(storeName: string): Promise<string> {
    const prefix = storeName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
    for (let i = 0; i < 5; i++) {
        const sku = `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        if (!(await Product.exists({ 'inventory.sku': sku }))) return sku;
    }
    return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
}

async function assertSkuFree(sku: string, exceptId?: string) {
    const existing = await Product.findOne({ 'inventory.sku': sku.toUpperCase() }).select('_id');
    if (existing && existing._id.toString() !== exceptId) {
        throw conflict(`SKU ${sku.toUpperCase()} is already in use.`);
    }
}

export async function getProduct(req: AuthRequest, res: Response) {
    const filter = await storeFilter(req.user!, req.query.storeId);
    const products = await Product.find(filter).sort({ createdAt: -1 });
    res.json({ products: products.map(serializeProduct) });
}

export async function createProduct(req: AuthRequest, res: Response) {
    const body = parseBody(createSchema, req.body);
    const user = req.user!;

    let storeId: string;
    if (user.role === 'SUPER_ADMIN') {
        if (!body.storeId) throw badRequest('Choose the store this product belongs to.');
        storeId = assertObjectId(body.storeId, 'store id');
        await assertStoreAccess(user, storeId);
    } else {
        storeId = await requireOwnerStore(user);
    }

    const store = await Store.findById(storeId);
    if (!store) throw notFound('Store not found.');

    const sku = body.sku ? body.sku.toUpperCase() : await generateSku(store.name);
    await assertSkuFree(sku);

    const product = await Product.create({
        storeId,
        storeName: store.name,
        name: body.name,
        slug: await uniqueSlug(Product, `${store.slug}-${body.name}`),
        description: body.description || '',
        category: body.category || 'General',
        price: body.price,
        compareAtPrice: body.compareAtPrice ?? undefined,
        inventory: {
            stockQuantity: body.stockQuantity,
            lowStockThreshold: body.lowStockThreshold ?? 5,
            sku,
        },
        status: body.status || 'ACTIVE',
        gatedTier: body.gatedTier || 'PUBLIC_MEMBER',
        images: body.imageUrl ? [body.imageUrl] : [],
        tags: body.tags || [],
        isFeatured: body.isFeatured ?? false,
    });

    logAudit('PRODUCT_CREATED', product._id.toString(), user.role, { storeId, name: product.name });
    res.status(201).json({ message: 'Product created.', product: serializeProduct(product), productId: product._id });
}

export async function updateProduct(req: AuthRequest, res: Response) {
    const productId = assertObjectId(req.params.productId, 'product id');
    const body = parseBody(updateSchema, req.body);

    const product = await Product.findById(productId);
    if (!product) throw notFound('Product not found.');
    await assertStoreAccess(req.user!, product.storeId);

    if (body.name !== undefined) product.name = body.name;
    if (body.description !== undefined) product.description = body.description;
    if (body.category !== undefined) product.category = body.category || 'General';
    if (body.price !== undefined) product.price = body.price;
    if (body.compareAtPrice !== undefined) product.compareAtPrice = body.compareAtPrice ?? undefined;
    if (body.stockQuantity !== undefined) product.inventory.stockQuantity = body.stockQuantity;
    if (body.lowStockThreshold !== undefined) product.inventory.lowStockThreshold = body.lowStockThreshold;
    if (body.sku !== undefined && body.sku) {
        await assertSkuFree(body.sku, productId);
        product.inventory.sku = body.sku.toUpperCase();
    }
    if (body.gatedTier !== undefined) product.gatedTier = body.gatedTier;
    if (body.status !== undefined) product.status = body.status;
    if (body.imageUrl !== undefined) product.images = body.imageUrl ? [body.imageUrl] : [];
    if (body.tags !== undefined) product.tags = body.tags;
    if (body.isFeatured !== undefined) product.isFeatured = body.isFeatured;
    product.markModified('inventory');
    await product.save();

    logAudit('PRODUCT_UPDATED', productId, req.user!.role, { fields: Object.keys(body) });
    res.json({ message: 'Product updated.', product: serializeProduct(product) });
}

export async function deleteProduct(req: AuthRequest, res: Response) {
    const productId = assertObjectId(req.params.productId, 'product id');
    const product = await Product.findById(productId);
    if (!product) throw notFound('Product not found.');
    await assertStoreAccess(req.user!, product.storeId);

    await product.deleteOne();
    logAudit('PRODUCT_DELETED', productId, req.user!.role, { storeId: product.storeId, name: product.name });
    res.json({ message: 'Product deleted.' });
}
