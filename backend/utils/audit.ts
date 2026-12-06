export function logAudit(action: string, userId: string, userRole: string, details: Record<string, unknown> = {}) {
    const logEntry = {
        timestamp: new Date().toISOString(),
        action,
        userId,
        userRole,
        ...details,
    };
    console.log('[AUDIT]', JSON.stringify(logEntry));
}
