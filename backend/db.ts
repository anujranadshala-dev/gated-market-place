import mongoose from 'mongoose';

let connection: Promise<typeof mongoose> | null = null;

/**
 * Returns a shared MongoDB connection.
 *
 * Serverless functions (Vercel) re-use the module between invocations, so the
 * connection promise is cached instead of opening a new pool per request.
 * A failed attempt clears the cache so the next request can retry rather than
 * crashing the whole process.
 */
export default function connectDB(uri: string | undefined = process.env.MONGO_DB): Promise<typeof mongoose> {
    if (mongoose.connection.readyState === 1) {
        return Promise.resolve(mongoose);
    }

    if (!connection) {
        if (!uri) {
            return Promise.reject(new Error('MONGO_DB is not set. Add your MongoDB connection string to the environment.'));
        }
        connection = mongoose
            .connect(uri, { serverSelectionTimeoutMS: 10_000 })
            .then((m) => {
                console.log(`MongoDB connected: ${m.connection.host}`);
                return m;
            })
            .catch((error) => {
                connection = null;
                throw error;
            });
    }

    return connection;
}
