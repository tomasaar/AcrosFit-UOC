import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs/operators';
import { Observable } from 'rxjs';
import {
  AuthState,
  AuthTokens,
  LoginRequest,
  RegisterRequest,
  User,
} from '../models/user.model';

const TOKEN_KEY = 'acros-fit-token';
const USER_KEY  = 'acros-fit-user';

// URL base de la API: en local apunta a localhost:3001; en producción (Vercel)
// utiliza la URL configurada o el servicio desplegado en Railway.
function resolveApiBase(): string {
  if (typeof window !== 'undefined') {
    const custom = (window as unknown as { __ACROS_API_URL__?: string }).__ACROS_API_URL__;
    if (custom) return custom;
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:3001/api';
    }
  }
  return 'https://acrosfit-uoc-production.up.railway.app/api';
}

export const API_BASE = resolveApiBase();

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http   = inject(HttpClient);
  private readonly router = inject(Router);

  // ── Estado reactivo ─────────────────────────────────────────────────────────
  private readonly _state = signal<AuthState>(this.loadState());

  /** Señales de solo lectura para los componentes */
  readonly user            = computed(() => this._state().user);
  readonly isAuthenticated = computed(() => this._state().isAuthenticated);
  readonly role            = computed(() => this._state().user?.role ?? null);

  // ── Operaciones de autenticación ─────────────────────────────────────────────

  login(req: LoginRequest): Observable<AuthTokens> {
    return this.http
      .post<AuthTokens>(`${API_BASE}/auth/login`, req)
      .pipe(tap(tokens => this.handleTokens(tokens)));
  }

  register(req: RegisterRequest): Observable<AuthTokens> {
    const selectedRole = req.role ?? 'client';
    const nextRoute = selectedRole === 'client' ? '/onboarding' : '/dashboard';
    return this.http
      .post<AuthTokens>(`${API_BASE}/auth/register`, req)
      .pipe(tap(tokens => this.handleTokens(tokens, nextRoute)));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this._state.set({ user: null, token: null, isAuthenticated: false });
    this.router.navigate(['/']);
  }

  /** Inicia sesión real contra la API NestJS + Supabase usando las cuentas sembradas de evaluación. */
  loginAsDemoRole(role: 'client' | 'trainer' | 'nutritionist'): Observable<AuthTokens> {
    const emails = {
      client: 'laura@acrosfit.es',
      trainer: 'marcos@acrosfit.es',
      nutritionist: 'raquel@acrosfit.es',
    };
    return this.login({ email: emails[role], password: 'AcrosFit!2027' });
  }

  getToken(): string | null {
    return this._state().token;
  }

  updateUserName(name: string): void {
    const clean = name.trim();
    const cur = this._state();
    if (!clean || !cur.user) return;
    const updatedUser: User = { ...cur.user, name: clean };
    this._state.set({ ...cur, user: updatedUser });
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
  }

  // ── Helpers privados ─────────────────────────────────────────────────────────

  private handleTokens(tokens: AuthTokens, redirectTo = '/dashboard'): void {
    const user: User = this.decodeUser(tokens.access_token);
    this._state.set({ user, token: tokens.access_token, isAuthenticated: true });
    localStorage.setItem(TOKEN_KEY, tokens.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.router.navigate([redirectTo]);
  }

  /** Decodifica el payload del JWT en UTF-8 (sin verificar firma — la verificación es del servidor). */
  private decodeUser(token: string): User {
    try {
      const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
      const payload = JSON.parse(new TextDecoder().decode(bytes));
      return {
        id:    payload.sub  ?? '',
        email: payload.email ?? '',
        role: payload.role,
        name:  payload.name,
      };
    } catch {
      throw new Error('La API devolvió un token de acceso no válido.');
    }
  }

  /** Restores valid app sessions and discards tokens from the removed demo login. */
  private loadState(): AuthState {
    const token = localStorage.getItem(TOKEN_KEY);
    const raw   = localStorage.getItem(USER_KEY);
    if (token?.startsWith('demo-jwt-token-')) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      return { user: null, token: null, isAuthenticated: false };
    }
    if (token && raw) {
      try {
        const user: User = JSON.parse(raw);
        return { user, token, isAuthenticated: true };
      } catch { /* ignorar — datos corruptos */ }
    }
    return { user: null, token: null, isAuthenticated: false };
  }
}
