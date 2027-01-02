import { HttpClient } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { API_BASE, AuthService } from './auth';

export type MvpRole = 'client' | 'trainer' | 'nutritionist';

export interface CheckInEntry {
  id: string;
  date: string;
  energy: number;
  sleep: number;
  stress: 'low' | 'medium' | 'high';
  barriers: string;
}

export interface ActivitySession {
  id: string;
  day: string;
  title: string;
  duration: string;
  type: string;
  status: 'completed' | 'pending' | 'planned';
  notes?: string;
}

export interface NutritionItem {
  id: string;
  meal: string;
  timeWindow: string;
  description: string;
  macronutrients: string;
  advice: string;
}

export interface ChangeProposal {
  id: string;
  author: string;
  authorRole: 'trainer' | 'nutritionist';
  domain: 'Actividad Física' | 'Nutrición';
  targetSummary: string;
  reason: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  clientComment?: string;
}

export interface AuditEvent {
  id: string;
  author: string;
  authorRole: MvpRole;
  action: string;
  date: string;
  reason?: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'client' | 'trainer' | 'nutritionist' | 'admin';
  isBlocked: boolean;
  createdAt: string;
  detail?: string | null;
  relations?: string[];
}

export interface ClientOnboardingSummary {
  goal: string | null;
  weeklyDays: number;
  timeSlot: string | null;
  workContext: string | null;
  trainingPlace: string | null;
  dietPreference: string | null;
  sensitivities: string;
  onboardingCompleted: boolean;
}

export interface AssignedClientOption {
  id: string;
  name: string;
  email: string;
}

export interface MvpState {
  clientId?: string | null;
  clientName?: string | null;
  assignedClients?: AssignedClientOption[];
  trainerName?: string | null;
  trainerSpecialty?: string | null;
  trainerAffinity?: number;
  nutritionistName?: string | null;
  nutritionistSpecialty?: string | null;
  nutritionistAffinity?: number;
  teamCompatibility?: number;
  clientOnboarding?: ClientOnboardingSummary | null;
  teamStatus: 'proposed' | 'active';
  planStatus: 'active' | 'pending_approval';
  weeklyTargetDays: number;
  sessions: ActivitySession[];
  nutrition: NutritionItem[];
  checkIns: CheckInEntry[];
  proposals: ChangeProposal[];
  auditLog: AuditEvent[];
}

const EMPTY_STATE: MvpState = {
  teamStatus: 'proposed',
  planStatus: 'active',
  weeklyTargetDays: 3,
  sessions: [],
  nutrition: [],
  checkIns: [],
  proposals: [],
  auditLog: [],
};

@Injectable({ providedIn: 'root' })
export class CoordinationService {
  private readonly http = inject(HttpClient);
  private readonly authSvc = inject(AuthService);

  private readonly _state = signal<MvpState>(structuredClone(EMPTY_STATE));
  private readonly _selectedClientId = signal<string | null>(null);
  private readonly _adminUsers = signal<AdminUser[]>([]);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const u = this.authSvc.user();
      if (u && this.authSvc.getToken()) {
        this.loadState();
        if (u.role === 'admin') {
          this.loadAdminUsers();
        } else {
          this._adminUsers.set([]);
        }
      } else {
        this._state.set(structuredClone(EMPTY_STATE));
        this._adminUsers.set([]);
      }
    });
  }

  readonly state = this._state.asReadonly();
  readonly adminUsers = this._adminUsers.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  readonly pendingProposals = computed(() =>
    this._state().proposals.filter(p => p.status === 'pending'),
  );
  readonly latestCheckIn = computed(() => this._state().checkIns[0] ?? null);
  readonly completedSessionsCount = computed(
    () => this._state().sessions.filter(s => s.status === 'completed').length,
  );

  loadState(clientId?: string): void {
    const targetId = clientId ?? this._selectedClientId();
    if (clientId) this._selectedClientId.set(clientId);
    const query = targetId ? `?clientId=${encodeURIComponent(targetId)}` : '';
    this._loading.set(true);
    this._error.set(null);
    this.http.get<MvpState>(`${API_BASE}/mvp/state${query}`).subscribe({
      next: (s) => {
        this._state.set(s);
        if (s.clientId && !this._selectedClientId()) {
          this._selectedClientId.set(s.clientId);
        }
        this._loading.set(false);
      },
      error: (err) => {
        this._loading.set(false);
        this._error.set(err?.error?.message || 'No se pudo cargar el estado desde el servidor.');
      },
    });
  }

  selectClient(clientId: string): void {
    this._selectedClientId.set(clientId);
    this.loadState(clientId);
  }

  setStateFromServer(state: MvpState): void {
    this._state.set(state);
  }

  acceptTeam(): void {
    this.http.post<MvpState>(`${API_BASE}/mvp/team/accept`, {}).subscribe({
      next: (s) => this._state.set(s),
      error: (err) => this._error.set(err?.error?.message || 'No se pudo confirmar el equipo.'),
    });
  }

  setWeeklyTargetDays(days: number): void {
    const cleanDays = Math.max(1, Math.min(7, Number(days) || 3));
    if (cleanDays === this._state().weeklyTargetDays) return;
    this.http.put(`${API_BASE}/mvp/profile`, { weeklyDays: cleanDays }).subscribe({
      next: () => this.loadState(),
      error: (err) => this._error.set(err?.error?.message || 'No se pudo actualizar la disponibilidad semanal.'),
    });
  }

  toggleSessionStatus(sessionId: string): void {
    const targetId = this._selectedClientId() ?? this._state().clientId;
    const query = targetId ? `?clientId=${encodeURIComponent(targetId)}` : '';
    this.http.post<MvpState>(`${API_BASE}/mvp/sessions/${sessionId}/toggle${query}`, {}).subscribe({
      next: (s) => this._state.set(s),
      error: (err) => this._error.set(err?.error?.message || 'No se pudo actualizar la sesión.'),
    });
  }

  submitCheckIn(entry: Omit<CheckInEntry, 'id' | 'date'>): void {
    this.http.post<MvpState>(`${API_BASE}/mvp/checkins`, entry).subscribe({
      next: (s) => this._state.set(s),
      error: (err) => this._error.set(err?.error?.message || 'No se pudo registrar el check-in.'),
    });
  }

  createProposal(
    authorRole: 'trainer' | 'nutritionist',
    targetSummary: string,
    reason: string,
  ): void {
    const clientId = this._selectedClientId() ?? this._state().clientId ?? undefined;
    this.http
      .post<MvpState>(`${API_BASE}/mvp/proposals`, {
        targetSummary: targetSummary.trim(),
        reason: reason.trim(),
        asRole: authorRole,
        clientId,
      })
      .subscribe({
        next: (s) => this._state.set(s),
        error: (err) => this._error.set(err?.error?.message || 'No se pudo enviar la propuesta.'),
      });
  }

  decideProposal(proposalId: string, decision: 'accepted' | 'rejected', comment?: string): void {
    this.http
      .post<MvpState>(`${API_BASE}/mvp/proposals/${proposalId}/decide`, {
        decision,
        comment: comment?.trim() || undefined,
      })
      .subscribe({
        next: (s) => this._state.set(s),
        error: (err) => this._error.set(err?.error?.message || 'No se pudo registrar tu decisión.'),
      });
  }

  loadAdminUsers(): void {
    this.http.get<AdminUser[]>(`${API_BASE}/mvp/admin/users`).subscribe({
      next: (users) => this._adminUsers.set(users),
      error: (err) => this._error.set(err?.error?.message || 'No se pudo cargar el listado de perfiles.'),
    });
  }

  toggleBlockUser(userId: string): void {
    this.http.patch<AdminUser[]>(`${API_BASE}/mvp/admin/users/${userId}/toggle-block`, {}).subscribe({
      next: (users) => this._adminUsers.set(users),
      error: (err) => this._error.set(err?.error?.message || 'No se pudo actualizar el estado del usuario.'),
    });
  }

  deleteAdminUser(userId: string): void {
    this.http.delete<AdminUser[]>(`${API_BASE}/mvp/admin/users/${userId}`).subscribe({
      next: (users) => this._adminUsers.set(users),
      error: (err) => this._error.set(err?.error?.message || 'No se pudo eliminar el usuario.'),
    });
  }
}
