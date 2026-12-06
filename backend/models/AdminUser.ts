import mongoose, { Document, Schema } from 'mongoose';

export type AdminRole = 'SUPER_ADMIN' | 'STORE_OWNER';

export interface IAdminUser extends Document {
    email: string;
    name: string;
    password: string;
    role: AdminRole;
    assignedStoreId?: string;
    createdAt: Date;
    updatedAt: Date;
    lastLoginAt?: Date;
    passwordLastChangedAt?: Date;
    avatarUrl?: string;
    isEmailVerified: boolean;
    emailVerificationToken?: string;
    emailVerificationExpires?: Date;
    loginAttempts?: number;
    lockedUntil?: Date;
    /** Demo accounts are shared with every visitor, so destructive changes are blocked. */
    isDemo?: boolean;
    /** Created by a demo user; removed by the daily demo reset. */
    demoSandbox?: boolean;
}

const adminUserSchema = new Schema<IAdminUser>(
    {
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        name: { type: String, required: true, trim: true },
        password: { type: String, required: true, select: false },
        role: { type: String, enum: ['SUPER_ADMIN', 'STORE_OWNER'], required: true },
        assignedStoreId: String,
        lastLoginAt: Date,
        passwordLastChangedAt: Date,
        avatarUrl: String,
        isEmailVerified: { type: Boolean, default: false },
        emailVerificationToken: { type: String, select: false },
        emailVerificationExpires: Date,
        loginAttempts: { type: Number, default: 0 },
        lockedUntil: Date,
        isDemo: { type: Boolean, default: false, index: true },
        demoSandbox: { type: Boolean, default: false, index: true },
    },
    { timestamps: true },
);

export default mongoose.model<IAdminUser>('AdminUser', adminUserSchema);
