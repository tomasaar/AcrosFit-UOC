import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap, catchError } from 'rxjs/operators';
import { Observable, of, throwError } from 'rxjs';
import {
  AuthState,
  AuthTokens,
  LoginRequest,
  RegisterRequest,
  User,
} from '../models/user.model';

const TOKEN_KEY = 'acros-fit-token';
const USER_KEY  = 'acros-fit-user';
const REGISTERED_USERS_KEY = 'acros-fit-registered-users';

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
    const isRemoteNoCustomApi = this.isRemoteWithoutCustomApi();
    if (isRemoteNoCustomApi) {
      const tokens = this.tryLocalAuthLogin(req.email, req.password);
      if (tokens) {
        this.handleTokens(tokens);
        return of(tokens);
      }
      return throwError(() => ({ status: 401, message: 'Credenciales incorrectas.' }));
    }

    return this.http
      .post<AuthTokens>(`${API_BASE}/auth/login`, req)
      .pipe(
        tap(tokens => this.handleTokens(tokens)),
        catchError(err => {
          if (err?.status === 0) {
            const tokens = this.tryLocalAuthLogin(req.email, req.password);
            if (tokens) {
              this.handleTokens(tokens);
              return of(tokens);
            }
            return throwError(() => ({ status: 401, message: 'Credenciales incorrectas.' }));
          }
          return throwError(() => err);
        }),
      );
  }

  register(req: RegisterRequest): Observable<AuthTokens> {
    const selectedRole = req.role ?? 'client';
    const nextRoute = selectedRole === 'client' ? '/onboarding' : '/dashboard';
    if (this.isRemoteWithoutCustomApi()) {
      const res = this.tryLocalRegister(req);
      if ('status' in res) return throwError(() => res);
      this.handleTokens(res, nextRoute);
      return of(res);
    }

    return this.http
      .post<AuthTokens>(`${API_BASE}/auth/register`, req)
      .pipe(
        tap(tokens => this.handleTokens(tokens, nextRoute)),
        catchError(err => {
          if (err?.status === 0) {
            const res = this.tryLocalRegister(req);
            if ('status' in res) return throwError(() => res);
            this.handleTokens(res, nextRoute);
            return of(res);
          }
          return throwError(() => err);
        }),
      );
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

  private isRemoteWithoutCustomApi(): boolean {
    if (typeof window === 'undefined') return false;
    const custom = (window as unknown as { __ACROS_API_URL__?: string }).__ACROS_API_URL__;
    if (custom) return false;
    const host = window.location.hostname;
    return host !== 'localhost' && host !== '127.0.0.1';
  }

  private getDocumentedAccounts(): Record<string, { id: string; name: string; role: User['role']; pass: string }> {
    return {
      'tacosta@uoc.edu': { id: 'usr-master-01', name: 'Tomás Acosta (Maestro)', role: 'admin', pass: 'AcrosFit!2027Master' },
      'laura@acrosfit.es': { id: 'demo-client-01', name: 'Laura Martínez', role: 'client', pass: 'AcrosFit!2027' },
      'marcos@acrosfit.es': { id: 'demo-trainer-01', name: 'Marcos Vargas', role: 'trainer', pass: 'AcrosFit!2027' },
      'raquel@acrosfit.es': { id: 'demo-nutri-01', name: 'Raquel Gómez', role: 'nutritionist', pass: 'AcrosFit!2027' },
    };
  }

  private getRegisteredAccounts(): Record<string, { id: string; name: string; role: User['role']; pass: string }> {
    try {
      const raw = localStorage.getItem(REGISTERED_USERS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private tryLocalAuthLogin(email: string, password: string): AuthTokens | null {
    const normalized = email.trim().toLowerCase();
    const all = { ...this.getDocumentedAccounts(), ...this.getRegisteredAccounts() };
    const match = all[normalized];
    if (!match || match.pass !== password) return null;
    const payload = btoa(JSON.stringify({ sub: match.id, email: normalized, role: match.role, name: match.name }));
    return { access_token: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}.eval_session` };
  }

  private tryLocalRegister(req: RegisterRequest): AuthTokens | { status: number; message: string } {
    const normalized = req.email.trim().toLowerCase();
    const existing = { ...this.getDocumentedAccounts(), ...this.getRegisteredAccounts() };
    if (existing[normalized]) {
      return { status: 409, message: 'Ya existe una cuenta con ese correo.' };
    }
    const newUser = {
      id: `usr-${Date.now()}`,
      name: req.name.trim(),
      role: (req.role ?? 'client') as User['role'],
      pass: req.password,
    };
    const reg = this.getRegisteredAccounts();
    reg[normalized] = newUser;
    localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(reg));
    const payload = btoa(JSON.stringify({ sub: newUser.id, email: normalized, role: newUser.role, name: newUser.name }));
    return { access_token: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}.eval_session` };
  }
}
