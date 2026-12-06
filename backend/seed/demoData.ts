import AdminUser from '../models/AdminUser.js';
import ClientUser from '../models/clientUser.js';
import Order, { IStatusEvent, OrderStatus } from '../models/order.js';
import Product from '../models/product.js';
import Store from '../models/store.js';
import { hashPassword } from '../utils/password.js';
import { CustomerTier, priceOrder, roundMoney } from '../utils/tiers.js';

/**
 * The public demo: three stores, their owners, a super admin and four
 * shoppers (one per loyalty tier), plus two weeks of orders so the
 * dashboards have something to show.
 *
 * Every visitor shares these accounts, so `resetDemoData()` can rebuild them
 * at any time. It only touches documents flagged `isDemo` / `demoSandbox` and
 * data that belongs to demo stores — real accounts and stores are left alone.
 */

export const DEMO_PASSWORD = 'Demo@1234';

export const DEMO_ACCOUNTS = {
    superAdmin: { email: 'admin@gatedpulse.example', name: 'Ava Sharma' },
    owners: {
        maison: { email: 'owner@maisonnoir.example', name: 'Kabir Malhotra' },
        aurum: { email: 'owner@aurumaudio.example', name: 'Isha Kapoor' },
        terra: { email: 'owner@terraandco.example', name: 'Dev Raghavan' },
    },
    shoppers: {
        bronze: { username: 'aanya', email: 'aanya@shopper.example', name: 'Aanya Iyer', tier: 'BRONZE' as CustomerTier },
        silver: { username: 'kavya', email: 'kavya@shopper.example', name: 'Kavya Reddy', tier: 'SILVER' as CustomerTier },
        gold: { username: 'rohan', email: 'rohan@shopper.example', name: 'Rohan Mehta', tier: 'GOLD' as CustomerTier },
        vip: { username: 'meera', email: 'meera@shopper.example', name: 'Meera Nair', tier: 'VIP_BLACK' as CustomerTier },
    },
};

const img = (id: string, w = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&auto=format&fit=crop&q=80`;

type Tier = 'PUBLIC_MEMBER' | 'SILVER' | 'GOLD' | 'VIP_BLACK';
interface DemoProduct {
    name: string;
    category: string;
    price: number;
    compareAtPrice?: number;
    stock: number;
    tier: Tier;
    image: string;
    description: string;
    featured?: boolean;
    tags?: string[];
}

const STORES: {
    key: keyof typeof DEMO_ACCOUNTS.owners;
    name: string;
    slug: string;
    category: string;
    tier: 'PREMIUM_BRAND' | 'LUXURY_EXCLUSIVE' | 'ENTERPRISE';
    accentColor: string;
    description: string;
    logo: string;
    banner: string;
    products: DemoProduct[];
}[] = [
    {
        key: 'maison',
        name: 'Maison Noir',
        slug: 'maison-noir',
        category: 'Fashion & Leather',
        tier: 'LUXURY_EXCLUSIVE',
        accentColor: '#b45309',
        description: 'Hand-finished leather goods, fine jewellery and timepieces — released to members in small, numbered runs.',
        logo: img('1594223274512-ad4803739b7c', 200),
        banner: img('1445205170230-053b83016050', 1600),
        products: [
            { name: 'Heritage Bifold Wallet', category: 'Leather', price: 6499, compareAtPrice: 7999, stock: 42, tier: 'PUBLIC_MEMBER', image: '1627123424574-724758594e93', description: 'Full-grain vegetable-tanned leather, eight card slots and a hand-stitched edge that ages beautifully.', tags: ['Bestseller'] },
            { name: 'Riviera Chain Shoulder Bag', category: 'Bags', price: 18900, stock: 14, tier: 'PUBLIC_MEMBER', image: '1566150905458-1bf1fc113f0d', description: 'Blush calf leather with a hand-painted chevron and a polished curb-chain strap. Made for long summer lunches.', featured: true },
            { name: 'Atelier Satchel in Teal', category: 'Bags', price: 24500, compareAtPrice: 28000, stock: 9, tier: 'SILVER', image: '1594223274512-ad4803739b7c', description: 'Structured pebble-grain satchel with a brass push-lock, suede-lined interior and detachable strap.' },
            { name: 'Aviator Leather Jacket', category: 'Outerwear', price: 42000, stock: 6, tier: 'SILVER', image: '1551028719-00167b16eac5', description: 'Lambskin biker silhouette with quilted shoulders and a satin lining. Numbered edition of 50.' },
            { name: 'Meridian Automatic Watch', category: 'Timepieces', price: 89000, stock: 4, tier: 'GOLD', image: '1523275335684-37898b6baf30', description: 'Swiss automatic movement, sapphire crystal and a 42-hour power reserve on an Italian leather strap.', featured: true },
            { name: 'Celeste Gemstone Pendant', category: 'Jewellery', price: 64000, stock: 5, tier: 'GOLD', image: '1599643478518-a784e5dc4c8f', description: 'London blue topaz on an 18k gold-vermeil chain, paired with a pavé crescent charm.' },
            { name: 'Solstice Halo Ring', category: 'Jewellery', price: 245000, stock: 2, tier: 'VIP_BLACK', image: '1605100804763-247f67b3557e', description: 'A 1.2ct lab-grown diamond in a rose-gold halo setting. Offered privately to Black members only.', featured: true, tags: ['Members only'] },
            { name: 'Noir Polarised Sunglasses', category: 'Accessories', price: 12900, stock: 0, tier: 'PUBLIC_MEMBER', image: '1511499767150-a48a237f0083', description: 'Acetate frames with polarised CR-39 lenses. Sold out — restock coming soon.' },
        ],
    },
    {
        key: 'aurum',
        name: 'Aurum Audio',
        slug: 'aurum-audio',
        category: 'Audio & Tech',
        tier: 'PREMIUM_BRAND',
        accentColor: '#4f46e5',
        description: 'Studio-grade listening gear, tuned in-house and shipped first to our listening club.',
        logo: img('1505740420928-5e560c06d30e', 200),
        banner: img('1461360228754-6e81c478b882', 1600),
        products: [
            { name: 'Pulse Wireless Headphones', category: 'Headphones', price: 14999, compareAtPrice: 17999, stock: 60, tier: 'PUBLIC_MEMBER', image: '1505740420928-5e560c06d30e', description: '40-hour battery, adaptive noise cancelling and memory-foam cushions in a fold-flat frame.', tags: ['Bestseller'] },
            { name: 'Studio Monitor Headphones', category: 'Headphones', price: 9999, stock: 35, tier: 'PUBLIC_MEMBER', image: '1583394838336-acd977736f90', description: 'Closed-back reference cans with a flat response curve for mixing and long sessions.' },
            { name: 'Alloy Open-Back Headphones', category: 'Headphones', price: 32000, stock: 12, tier: 'SILVER', image: '1484704849700-f032a568e944', description: 'Machined aluminium cups and planar drivers for a wide, airy soundstage.', featured: true },
            { name: 'Bookshelf Speaker Pair', category: 'Speakers', price: 54000, stock: 8, tier: 'SILVER', image: '1531104985437-603d6490e6d4', description: 'Walnut-veneer active monitors with Bluetooth 5.3, optical input and a built-in DAC.' },
            { name: 'Broadcast Dynamic Microphone', category: 'Studio', price: 28500, stock: 15, tier: 'PUBLIC_MEMBER', image: '1590602847861-f357a9332bbc', description: 'Cardioid dynamic mic with internal shock mount, made for podcasts and vocals.' },
            { name: 'Reference Turntable', category: 'Vinyl', price: 148000, stock: 3, tier: 'GOLD', image: '1539375665275-f9de415ef9ac', description: 'Belt-driven deck on a damped acrylic plinth, carbon tonearm and a hand-aligned moving-coil cartridge.', featured: true },
            { name: 'Low-Profile Wireless Keyboard', category: 'Desk', price: 11500, stock: 25, tier: 'PUBLIC_MEMBER', image: '1587829741301-dc798b83add3', description: 'Hot-swappable tactile switches, aluminium case and per-key white backlight.' },
            { name: 'Reference Listening Room Session', category: 'Experiences', price: 75000, stock: 4, tier: 'VIP_BLACK', image: '1518455027359-f3f8164ba6bd', description: 'A private, three-hour session with our acoustic engineer to tune your room. Black members only.', tags: ['Members only'] },
        ],
    },
    {
        key: 'terra',
        name: 'Terra & Co.',
        slug: 'terra-and-co',
        category: 'Home & Living',
        tier: 'PREMIUM_BRAND',
        accentColor: '#059669',
        description: 'Considered furniture, lighting and objects for calm homes — sourced from independent makers.',
        logo: img('1485955900006-10f4d324d411', 200),
        banner: img('1556228453-efd6c1ff04f6', 1600),
        products: [
            { name: 'Ember Soy Candle', category: 'Objects', price: 1899, stock: 120, tier: 'PUBLIC_MEMBER', image: '1602874801007-bd458bb1b8b6', description: 'Hand-poured soy wax with cedar, amber and smoked vanilla. 55-hour burn.', tags: ['Bestseller'] },
            { name: 'Stoneware Mug Set', category: 'Kitchen', price: 2499, stock: 80, tier: 'PUBLIC_MEMBER', image: '1514228742587-6b1558fcca3d', description: 'Four wheel-thrown mugs in a satin chalk glaze. Dishwasher safe.' },
            { name: 'Fiddle Leaf Fig, 4ft', category: 'Plants', price: 3499, stock: 30, tier: 'PUBLIC_MEMBER', image: '1485955900006-10f4d324d411', description: 'Nursery-grown and delivered in a breathable grow pot with care notes.' },
            { name: 'Halden Pendant Lamp', category: 'Lighting', price: 8900, stock: 22, tier: 'PUBLIC_MEMBER', image: '1513506003901-1e6a229e2d15', description: 'Powder-coated steel dome with a warm, glare-free diffuser.' },
            { name: 'Saffron Accent Chair', category: 'Furniture', price: 38500, compareAtPrice: 44000, stock: 7, tier: 'SILVER', image: '1586023492125-27b2c045efd7', description: 'Mid-century frame in solid ash, upholstered in a mustard bouclé.', featured: true },
            { name: 'Ivory Tufted Armchair', category: 'Furniture', price: 46000, stock: 5, tier: 'SILVER', image: '1567538096630-e0c55bd6374c', description: 'Deep-buttoned linen blend on turned white-oak legs.' },
            { name: 'Hand-Knotted Wool Rug', category: 'Textiles', price: 125000, stock: 3, tier: 'GOLD', image: '1600166898405-da9535204843', description: '8×10 ft, hand-knotted over four months in Bhadohi. Natural dyes only.', featured: true },
            { name: 'Linen Lounge Sofa', category: 'Furniture', price: 215000, stock: 2, tier: 'VIP_BLACK', image: '1578500494198-246f612d3b3d', description: 'Three-seater with feather-wrapped cushions and washable Belgian linen covers. Black members only.', tags: ['Members only'] },
        ],
    },
];

/** Kavya (Silver) starts this close to the ₹10L Gold threshold. */
export const SILVER_SHOPPER_SPEND = 960_000;

const DEMO_ADDRESSES: Record<string, { street: string; city: string; state: string; zipCode: string; phone: string }> = {
    aanya: { street: '14 Lavelle Road', city: 'Bengaluru', state: 'Karnataka', zipCode: '560001', phone: '+91 98450 11223' },
    rohan: { street: '7 Carter Road, Bandra West', city: 'Mumbai', state: 'Maharashtra', zipCode: '400050', phone: '+91 98200 44556' },
    kavya: { street: '8-2-293 Road No. 12, Banjara Hills', city: 'Hyderabad', state: 'Telangana', zipCode: '500034', phone: '+91 98490 33441' },
    meera: { street: '22 Amrita Shergill Marg', city: 'New Delhi', state: 'Delhi', zipCode: '110003', phone: '+91 98110 77889' },
};

export interface ResetSummary {
    stores: number;
    products: number;
    shoppers: number;
    orders: number;
}

/** Removes every demo and sandbox document, plus anything inside demo stores. */
export async function clearDemoData(): Promise<void> {
    const demoStores = await Store.find({ $or: [{ isDemo: true }, { demoSandbox: true }] }).select('_id');
    const storeIds = demoStores.map((s) => s._id.toString());

    await Promise.all([
        Product.deleteMany({ storeId: { $in: storeIds } }),
        Order.deleteMany({ storeId: { $in: storeIds } }),
        Store.deleteMany({ _id: { $in: storeIds } }),
        AdminUser.deleteMany({ $or: [{ isDemo: true }, { demoSandbox: true }] }),
        ClientUser.deleteMany({ $or: [{ isDemo: true }, { demoSandbox: true }] }),
        // Also catch accounts whose seeded email was reused, so the reset never hits a duplicate key.
        AdminUser.deleteMany({ email: { $in: [DEMO_ACCOUNTS.superAdmin.email, ...Object.values(DEMO_ACCOUNTS.owners).map((o) => o.email)] } }),
        ClientUser.deleteMany({
            $or: [
                { email: { $in: Object.values(DEMO_ACCOUNTS.shoppers).map((s) => s.email) } },
                { username: { $in: Object.values(DEMO_ACCOUNTS.shoppers).map((s) => s.username) } },
            ],
        }),
    ]);
    // Real customers who were invited to a demo store lose only that access.
    await ClientUser.updateMany({ accessibleStoresId: { $in: storeIds } }, { $pull: { accessibleStoresId: { $in: storeIds } } });
    await Store.deleteMany({ slug: { $in: STORES.map((s) => s.slug) } });
}

function daysAgo(days: number, hour = 11): Date {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(hour, (days * 17) % 60, 0, 0);
    // "Today" at a fixed hour can still be in the future: keep every seeded time in the past.
    return notAfterNow(d, 120 + hour);
}

/** Clamps a seeded timestamp so it is at least `minutesAgo` (plus a small offset) before now. */
function notAfterNow(d: Date, minutesAgo = 0): Date {
    const latest = Date.now() - (20 + minutesAgo) * 60_000;
    return d.getTime() > latest ? new Date(latest) : d;
}

export async function resetDemoData(): Promise<ResetSummary> {
    await clearDemoData();
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const now = new Date();

    await AdminUser.create({
        ...DEMO_ACCOUNTS.superAdmin,
        password: passwordHash,
        role: 'SUPER_ADMIN',
        isEmailVerified: true,
        passwordLastChangedAt: now,
        isDemo: true,
    });

    const storeIdByKey = new Map<string, string>();
    const productsByStore = new Map<string, InstanceType<typeof Product>[]>();
    let productCount = 0;

    for (const def of STORES) {
        const ownerInfo = DEMO_ACCOUNTS.owners[def.key];
        const owner = await AdminUser.create({
            ...ownerInfo,
            password: passwordHash,
            role: 'STORE_OWNER',
            isEmailVerified: true,
            passwordLastChangedAt: now,
            isDemo: true,
        });
        const store = await Store.create({
            name: def.name,
            slug: def.slug,
            category: def.category,
            description: def.description,
            tier: def.tier,
            accentColor: def.accentColor,
            logoUrl: def.logo,
            bannerUrl: def.banner,
            status: 'ACTIVE',
            currency: 'INR',
            ownerId: owner._id.toString(),
            ownerName: owner.name,
            ownerEmail: owner.email,
            gatingConfig: { requireInvitation: true, allowedEmailDomains: [], autoApproveWhitelist: false },
            isDemo: true,
        });
        owner.assignedStoreId = store._id.toString();
        await owner.save();
        storeIdByKey.set(def.key, store._id.toString());

        const prefix = def.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
        const created = await Product.insertMany(
            def.products.map((p, i) => ({
                storeId: store._id.toString(),
                storeName: store.name,
                name: p.name,
                slug: `${def.slug}-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                description: p.description,
                category: p.category,
                price: p.price,
                compareAtPrice: p.compareAtPrice,
                inventory: { stockQuantity: p.stock, lowStockThreshold: 5, sku: `DEMO-${prefix}-${String(i + 1).padStart(3, '0')}` },
                status: 'ACTIVE',
                gatedTier: p.tier,
                images: [img(p.image)],
                tags: p.tags || [],
                isFeatured: Boolean(p.featured),
                createdAt: daysAgo(30 - i),
            })),
        );
        productsByStore.set(def.key, created);
        productCount += created.length;
    }

    const allStores = [...storeIdByKey.values()];
    const shopperDefs = [
        { ...DEMO_ACCOUNTS.shoppers.bronze, stores: [storeIdByKey.get('maison')!, storeIdByKey.get('aurum')!] },
        { ...DEMO_ACCOUNTS.shoppers.gold, stores: allStores },
        { ...DEMO_ACCOUNTS.shoppers.vip, stores: allStores },
        { ...DEMO_ACCOUNTS.shoppers.silver, stores: [storeIdByKey.get('maison')!, storeIdByKey.get('terra')!] },
    ];

    const shoppers = [];
    for (const s of shopperDefs) {
        const addr = DEMO_ADDRESSES[s.username];
        const address = { label: 'Home', isDefault: true, recipientName: s.name, country: 'India', apartment: '', ...addr };
        shoppers.push(
            await ClientUser.create({
                username: s.username,
                email: s.email,
                fullName: s.name,
                password: passwordHash,
                passwordLastChangedAt: now,
                accessibleStoresId: s.stores,
                assignedTier: s.tier,
                totalSpent: 0,
                status: 'Active',
                mobileNumber: addr.phone,
                savedAddresses: [address],
                address,
                isDemo: true,
            }),
        );
    }

    // Two weeks of order history across every stage of fulfilment.
    const plan: { shopper: number; store: string; items: [number, number][]; days: number; status: OrderStatus }[] = [
        { shopper: 1, store: 'maison', items: [[4, 1]], days: 13, status: 'Delivered' },
        { shopper: 2, store: 'terra', items: [[6, 1], [0, 2]], days: 12, status: 'Delivered' },
        { shopper: 0, store: 'aurum', items: [[0, 1]], days: 11, status: 'Delivered' },
        { shopper: 1, store: 'aurum', items: [[5, 1], [2, 1]], days: 10, status: 'Delivered' },
        { shopper: 2, store: 'maison', items: [[6, 1]], days: 9, status: 'Delivered' },
        { shopper: 3, store: 'maison', items: [[2, 1]], days: 9, status: 'Delivered' },
        { shopper: 1, store: 'terra', items: [[4, 1], [3, 2]], days: 8, status: 'Delivered' },
        { shopper: 0, store: 'maison', items: [[0, 1], [1, 1]], days: 7, status: 'Delivered' },
        { shopper: 2, store: 'aurum', items: [[7, 1], [3, 1]], days: 6, status: 'Delivered' },
        { shopper: 3, store: 'terra', items: [[4, 1]], days: 5, status: 'Out_for_Delivery' },
        { shopper: 1, store: 'maison', items: [[5, 1]], days: 5, status: 'Out_for_Delivery' },
        { shopper: 0, store: 'aurum', items: [[6, 1], [1, 1]], days: 4, status: 'Cancelled' },
        { shopper: 2, store: 'terra', items: [[7, 1]], days: 3, status: 'Out_for_Delivery' },
        { shopper: 1, store: 'aurum', items: [[4, 2]], days: 2, status: 'Packed' },
        { shopper: 2, store: 'maison', items: [[3, 1], [0, 1]], days: 1, status: 'Packed' },
        { shopper: 0, store: 'maison', items: [[1, 1]], days: 1, status: 'Pending' },
        { shopper: 3, store: 'terra', items: [[0, 2], [1, 1]], days: 1, status: 'Pending' },
        { shopper: 1, store: 'terra', items: [[2, 3], [1, 1]], days: 0, status: 'Pending' },
        { shopper: 2, store: 'aurum', items: [[0, 2]], days: 0, status: 'Pending' },
    ];

    const pipeline: OrderStatus[] = ['Pending', 'Packed', 'Out_for_Delivery', 'Delivered'];
    const carriers = ['BlueDart', 'Delhivery', 'DTDC Express'];
    const spend = new Map<number, number>();

    for (const [index, entry] of plan.entries()) {
        const shopper = shoppers[entry.shopper];
        const storeId = storeIdByKey.get(entry.store)!;
        const products = productsByStore.get(entry.store)!;
        const items = entry.items.map(([pi, qty]) => {
            const p = products[pi];
            return {
                productId: p._id.toString(),
                productName: p.name,
                sku: p.inventory.sku,
                quantity: qty,
                unitPrice: p.price,
                totalPrice: roundMoney(p.price * qty),
                isGatedExclusive: p.gatedTier !== 'PUBLIC_MEMBER',
                imageUrl: p.images[0],
            };
        });
        const pricing = priceOrder(items.reduce((s, i) => s + i.totalPrice, 0), shopper.assignedTier);
        const placedAt = daysAgo(entry.days, 9 + (index % 8));

        const history: IStatusEvent[] = [];
        const isCancelled = entry.status === 'Cancelled';
        const reached = isCancelled ? 0 : pipeline.indexOf(entry.status);
        for (let step = 0; step <= reached; step++) {
            history.push({
                status: pipeline[step],
                at: notAfterNow(new Date(placedAt.getTime() + step * 7 * 3600_000), (reached - step) * 15),
                note: ['Order placed', 'Packed at the store', 'Handed to courier', 'Delivered'][step],
            });
        }
        if (isCancelled) history.push({ status: 'Cancelled', at: notAfterNow(new Date(placedAt.getTime() + 3600_000)), note: 'Cancelled by customer' });

        const dispatched = reached >= 2;
        const address = shopper.savedAddresses[0];
        await Order.create([{
            orderNumber: `GP-DEMO-${String(index + 1).padStart(4, '0')}`,
            storeId,
            storeName: STORES.find((s) => s.key === entry.store)!.name,
            customer: { id: shopper._id.toString(), name: shopper.fullName, email: shopper.email, phone: shopper.mobileNumber, tier: shopper.assignedTier },
            shippingAddress: {
                recipientName: address.recipientName,
                street: address.street,
                city: address.city,
                state: address.state,
                postalCode: address.zipCode,
                country: address.country,
                phone: address.phone,
            },
            items,
            ...pricing,
            currency: 'INR',
            status: entry.status,
            paymentMethod: index % 3 === 0 ? 'CASH_ON_DELIVERY' : index % 3 === 1 ? 'UPI' : 'CARD',
            paymentStatus: isCancelled ? 'REFUNDED' : index % 3 === 0 && entry.status !== 'Delivered' ? 'PENDING' : 'PAID',
            logistics: dispatched
                ? {
                      carrierName: carriers[index % carriers.length],
                      trackingNumber: `TRK${(904512 + index * 7919).toString()}IN`,
                      driverName: ['Arjun', 'Sana', 'Vikram'][index % 3],
                      dispatchedAt: history[2]?.at,
                      estimatedDeliveryDate: new Date(placedAt.getTime() + 3 * 86400_000),
                      deliveredAt: history[3]?.at,
                  }
                : {},
            statusHistory: history,
            packedAt: reached >= 1 ? history[1].at : undefined,
            createdAt: placedAt,
            updatedAt: history[history.length - 1].at,
        }], { timestamps: false });

        if (!isCancelled) spend.set(entry.shopper, (spend.get(entry.shopper) || 0) + pricing.totalAmount);
    }

    // Lifetime spend: the seeded orders plus a believable history before them.
    // The Silver shopper is pinned ₹40,000 short of Gold, so one premium purchase shows an automatic promotion.
    const baseline = [38_500, 1_150_000, 2_400_000];
    for (const [i, shopper] of shoppers.entries()) {
        shopper.totalSpent = i === 3 ? SILVER_SHOPPER_SPEND : roundMoney(baseline[i] + (spend.get(i) || 0));
        await shopper.save();
    }

    return { stores: STORES.length, products: productCount, shoppers: shoppers.length, orders: plan.length };
}
