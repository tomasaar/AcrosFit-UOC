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

const API_BASE = resolveApiBase();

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
    return this.http
      .post<AuthTokens>(`${API_BASE}/auth/register`, req)
      .pipe(tap(tokens => this.handleTokens(tokens)));
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this._state.set({ user: null, token: null, isAuthenticated: false });
    this.router.navigate(['/']);
  }

  /** Acceso directo evaluativo para probar los 3 perfiles del MVP en despliegue público. */
  loginAsDemoRole(role: 'client' | 'trainer' | 'nutritionist'): void {
    const profiles = {
      client: { id: 'demo-client-01', email: 'laura@acrosfit.es', name: 'Laura Martínez', role: 'client' as const },
      trainer: { id: 'demo-trainer-01', email: 'marcos@acrosfit.es', name: 'Marcos Vargas', role: 'trainer' as const },
      nutritionist: { id: 'demo-nutri-01', email: 'raquel@acrosfit.es', name: 'Raquel Gómez', role: 'nutritionist' as const },
    };
    const user = profiles[role];
    const payload = btoa(JSON.stringify({ sub: user.id, email: user.email, role: user.role, name: user.name }));
    const token = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}.eval_session`;
    this._state.set({ user, token, isAuthenticated: true });
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.router.navigate(['/dashboard']);
  }

  getToken(): string | null {
    return this._state().token;
  }

  // ── Helpers privados ─────────────────────────────────────────────────────────

  private handleTokens(tokens: AuthTokens): void {
    const user: User = this.decodeUser(tokens.access_token);
    this._state.set({ user, token: tokens.access_token, isAuthenticated: true });
    localStorage.setItem(TOKEN_KEY, tokens.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.router.navigate(['/dashboard']);
  }

  /** Decodifica el payload del JWT (sin verificar firma — la verificación es del servidor). */
  private decodeUser(token: string): User {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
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
