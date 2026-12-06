import { HttpBackend, HttpClient, HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, catchError, finalize, map, shareReplay, switchMap, throwError } from 'rxjs';
import { API } from './api';
import { AuthStore } from './auth.store';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Endpoints where a 401 means "wrong credentials", not "session expired". */
const NO_REFRESH = ['/login', '/refresh', '/logout', '/register', '/verify-email', '/resend-verification'];

/**
 * Talks to the API without going through the interceptor, so fetching a CSRF
 * token or refreshing the session can never recurse.
 */
@Injectable({ providedIn: 'root' })
export class SessionTransport {
  private readonly raw = new HttpClient(inject(HttpBackend));
  private csrf$: Observable<string> | null = null;
  private refresh$: Observable<void> | null = null;

  csrfToken(): Observable<string> {
    this.csrf$ ??= this.raw.get<{ csrfToken: string }>(`${API}/csrf-token`, { withCredentials: true }).pipe(
      map((r) => r.csrfToken),
      catchError((e) => {
        this.csrf$ = null;
        return throwError(() => e);
      }),
      shareReplay(1),
    );
    return this.csrf$;
  }

  resetCsrf(): void {
    this.csrf$ = null;
  }

  /** One refresh at a time: concurrent 401s all wait for the same request. */
  refreshSession(): Observable<void> {
    this.refresh$ ??= this.raw.post(`${API}/refresh`, {}, { withCredentials: true }).pipe(
      map(() => undefined),
      finalize(() => (this.refresh$ = null)),
      shareReplay(1),
    );
    return this.refresh$;
  }
}

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API)) return next(req);

  const transport = inject(SessionTransport);
  const auth = inject(AuthStore);
  const path = req.url.slice(API.length);

  const send = (request: HttpRequest<unknown>) => {
    const withCreds = request.clone({ withCredentials: true });
    if (!MUTATING.has(request.method)) return next(withCreds);
    return transport.csrfToken().pipe(switchMap((token) => next(withCreds.clone({ setHeaders: { 'X-CSRF-Token': token } }))));
  };

  return send(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) return throwError(() => error);

      // A stale CSRF token: fetch a new one and replay once.
      if (error.status === 403 && /security token/i.test(error.error?.message ?? '')) {
        transport.resetCsrf();
        return send(req);
      }

      // Access token expired: refresh silently, then replay the original request.
      if (error.status === 401 && !NO_REFRESH.some((p) => path.startsWith(p))) {
        return transport.refreshSession().pipe(
          switchMap(() => send(req)),
          catchError(() => {
            auth.handleSessionExpired();
            return throwError(() => error);
          }),
        );
      }

      return throwError(() => error);
    }),
  );
};

