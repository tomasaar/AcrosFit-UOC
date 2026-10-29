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
  UserRole,
} from '../models/user.model';

const TOKEN_KEY = 'acros-fit-token';
const USER_KEY  = 'acros-fit-user';

// URL base de la API — en desarrollo apunta a localhost;
// se sobreescribirá con el entorno real en producción.
const API_BASE = 'http://localhost:3000';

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

  setDemoSession(role: UserRole, name?: string, email?: string): void {
    const defaultName = role === 'client' ? 'Laura Martínez' : (role === 'trainer' ? 'Marcos Vargas' : 'Elena Rodríguez');
    const defaultEmail = role === 'client' ? 'laura@acrosfit.es' : (role === 'trainer' ? 'marcos@acrosfit.es' : 'elena@acrosfit.es');
    const demoUser: User = {
      id: 'demo-' + role,
      email: email || defaultEmail,
      name: name || defaultName,
      role: role,
    };
    const demoToken = 'demo-jwt-token-' + role;
    this._state.set({ user: demoUser, token: demoToken, isAuthenticated: true });
    localStorage.setItem(TOKEN_KEY, demoToken);
    localStorage.setItem(USER_KEY, JSON.stringify(demoUser));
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
        role:  (payload.role as UserRole) ?? 'client',
        name:  payload.name,
      };
    } catch {
      return { id: '', email: '', role: 'client' };
    }
  }

  /** Intenta restaurar la sesión desde localStorage al iniciar la app. */
  private loadState(): AuthState {
    const token = localStorage.getItem(TOKEN_KEY);
    const raw   = localStorage.getItem(USER_KEY);
    if (token && raw) {
      try {
        const user: User = JSON.parse(raw);
        return { user, token, isAuthenticated: true };
      } catch { /* ignorar — datos corruptos */ }
    }
    return { user: null, token: null, isAuthenticated: false };
  }
}
