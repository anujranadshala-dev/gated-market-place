import { HttpErrorResponse } from '@angular/common/http';

/** Base URL for the API. "/api" is proxied to the backend in dev (Vite) and production (Vercel rewrite). */
export const API = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

/** Pulls a human-readable message out of any HTTP error. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Cannot reach the server. Check your connection and try again.';
    return (error.error && typeof error.error === 'object' && 'message' in error.error && String(error.error.message)) || fallback;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

/** Public URL of the shopper storefront, linked from the console. */
export const CLIENT_PORTAL_URL = (import.meta.env.VITE_CLIENT_PORTAL_URL || 'https://gated-market-place-client-portal.vercel.app').replace(/\/$/, '');
