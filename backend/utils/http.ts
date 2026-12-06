import { NextFunction, Request, RequestHandler, Response } from 'express';
import mongoose from 'mongoose';
import { z, ZodType } from 'zod';

/** An error that carries the HTTP status to answer with. */
export class HttpError extends Error {
    constructor(public status: number, message: string, public details?: unknown) {
        super(message);
    }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);
export const forbidden = (message = 'You do not have permission to do this.') => new HttpError(403, message);
export const notFound = (message = 'Not found.') => new HttpError(404, message);
export const conflict = (message: string) => new HttpError(409, message);

/** Wraps an async route handler so rejected promises reach the error middleware. */
export function asyncHandler<Req extends Request = Request>(
    fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
    return (req, res, next) => {
        fn(req as Req, res, next).catch(next);
    };
}

/** Parses a request body with a zod schema, answering 400 with readable messages on failure. */
export function parseBody<T extends ZodType>(schema: T, body: unknown): z.infer<T> {
    const result = schema.safeParse(body ?? {});
    if (!result.success) {
        const issues = result.error.issues.map((i) => ({
            field: i.path.join('.'),
            message: i.message,
        }));
        const first = issues[0];
        const message = first ? (first.field ? `${first.field}: ${first.message}` : first.message) : 'Invalid request.';
        throw badRequest(message, issues);
    }
    return result.data;
}

export function assertObjectId(id: string | undefined, label = 'id'): string {
    if (!id || !mongoose.isValidObjectId(id)) {
        throw badRequest(`Invalid ${label}.`);
    }
    return id;
}

export function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
