import { afterAll, beforeAll } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongo: MongoMemoryServer;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // Point the app at the in-memory server so tests can never reach a real database.
    process.env.MONGO_DB = mongo.getUri();
    await mongoose.connect(process.env.MONGO_DB);
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
});
