import app from './app.js';
import connectDB from './db.js';

const PORT = Number(process.env.PORT) || 5000;

connectDB().catch((error) => {
    console.error('Could not connect to MongoDB:', error instanceof Error ? error.message : error);
    console.error('The API will keep retrying on each request. Check MONGO_DB in backend/.env.');
});

const server = app.listen(PORT, () => {
    console.log(`GatedPulse API listening on http://localhost:${PORT}`);
});

const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export default app;
