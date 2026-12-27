import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth';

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

export interface MvpState {
  teamStatus: 'proposed' | 'active';
  planStatus: 'active' | 'pending_approval';
  weeklyTargetDays: number;
  sessions: ActivitySession[];
  nutrition: NutritionItem[];
  checkIns: CheckInEntry[];
  proposals: ChangeProposal[];
  auditLog: AuditEvent[];
}

const STORAGE_KEY = 'acros-fit-mvp-state-v1';

const INITIAL_STATE: MvpState = {
  teamStatus: 'proposed',
  planStatus: 'active',
  weeklyTargetDays: 3,
  sessions: [
    {
      id: 'w1',
      day: 'Lunes',
      title: 'Fuerza Funcional: Tren Superior + Core',
      duration: '45 min',
      type: 'Fuerza',
      status: 'completed',
      notes: 'Completado con buenas sensaciones en press y planchas.',
    },
    {
      id: 'w2',
      day: 'Miércoles',
      title: 'Carrera Progresiva + Movilidad',
      duration: '35 min',
      type: 'Cardio',
      status: 'pending',
      notes: 'Adaptado a horario laboral de tarde; intensidad moderada (RPE 6/10).',
    },
    {
      id: 'w3',
      day: 'Viernes',
      title: 'Fuerza: Tren Inferior + Estabilidad',
      duration: '50 min',
      type: 'Fuerza',
      status: 'planned',
      notes: 'Enfoque técnico sin llegar al fallo muscular.',
    },
  ],
  nutrition: [
    {
      id: 'n1',
      meal: 'Desayuno energético',
      timeWindow: '07:30 – 08:30',
      description: 'Tostada integral con aguacate, 2 huevos revueltos y fruta de temporada.',
      macronutrients: '420 kcal · 22g P · 44g HC · 18g G',
      advice: 'Priorizar hidratación previa antes de la jornada laboral.',
    },
    {
      id: 'n2',
      meal: 'Comida principal (días de entreno)',
      timeWindow: '14:00 – 15:00',
      description: 'Salmón o tofu a la plancha con quinoa, brócoli y aceite de oliva virgen extra.',
      macronutrients: '580 kcal · 36g P · 52g HC · 22g G',
      advice: 'Recarga de carbohidratos complejos sincronizada con la sesión de tarde.',
    },
    {
      id: 'n3',
      meal: 'Cena ligera recuperadora',
      timeWindow: '20:30 – 21:30',
      description: 'Crema de calabacín con yogur proteico natural y puñado de nueces.',
      macronutrients: '360 kcal · 24g P · 26g HC · 16g G',
      advice: 'Fácil digestión para favorecer el descanso nocturno.',
    },
  ],
  checkIns: [
    {
      id: 'ci-1',
      date: 'Hace 5 días',
      energy: 4,
      sleep: 4,
      stress: 'medium',
      barriers: 'Semana con dos reuniones tardías; pude cumplir las sesiones acortando el calentamiento.',
    },
  ],
  proposals: [
    {
      id: 'prop-1',
      author: 'Marcos Vargas',
      authorRole: 'trainer',
      domain: 'Actividad Física',
      targetSummary: 'Ajustar carrera del miércoles de 45 min a 35 min (RPE 6/10)',
      reason: 'Para evitar fatiga acumulada tras las jornadas laborales largas declaradas en tu último check-in.',
      status: 'pending',
      createdAt: 'Hoy, 10:15',
    },
  ],
  auditLog: [
    {
      id: 'a1',
      author: 'Marcos Vargas',
      authorRole: 'trainer',
      action: 'Propuso ajuste en sesión del miércoles (45 -> 35 min)',
      date: 'Hoy, 10:15',
      reason: 'Adaptación a carga laboral de la semana 4.',
    },
    {
      id: 'a2',
      author: 'Raquel Gómez',
      authorRole: 'nutritionist',
      action: 'Sincronizó cena ligera recuperadora en días de fuerza',
      date: 'Ayer, 18:30',
      reason: 'Mejorar descanso nocturno y recuperación muscular.',
    },
    {
      id: 'a3',
      author: 'Laura Martínez',
      authorRole: 'client',
      action: 'Aprobó el plan coordinado inicial (Semana 4)',
      date: 'Hace 4 días',
      reason: 'Horario viable con trabajo híbrido.',
    },
  ],
};

const DEMO_SHARED_IDS = new Set([
  'usr-master-01',
  'demo-client-01',
  'demo-trainer-01',
  'demo-nutri-01',
]);

@Injectable({ providedIn: 'root' })
export class CoordinationService {
  private readonly authSvc = inject(AuthService);
  private currentKey = `${STORAGE_KEY}-demo`;
  private readonly _state = signal<MvpState>(structuredClone(INITIAL_STATE));

  constructor() {
    effect(() => {
      const u = this.authSvc.user();
      const nextKey = !u || DEMO_SHARED_IDS.has(u.id)
        ? `${STORAGE_KEY}-demo`
        : `${STORAGE_KEY}-user-${u.id}`;
      this.currentKey = nextKey;
      this._state.set(this.loadForKey(nextKey, u?.name));
    });
  }

  readonly state = this._state.asReadonly();
  readonly pendingProposals = computed(() =>
    this._state().proposals.filter(p => p.status === 'pending'),
  );
  readonly latestCheckIn = computed(() => this._state().checkIns[0] ?? null);
  readonly completedSessionsCount = computed(
    () => this._state().sessions.filter(s => s.status === 'completed').length,
  );

  acceptTeam(): void {
    this.updateState(s => ({
      ...s,
      teamStatus: 'active',
      auditLog: [
        {
          id: `a-${Date.now()}`,
          author: 'Laura Martínez',
          authorRole: 'client',
          action: 'Confirmó asignación del equipo multiprofesional (Marcos y Raquel)',
          date: 'Ahora mismo',
          reason: 'Aceptación explícita tras revisar compatibilidad.',
        },
        ...s.auditLog,
      ],
    }));
  }

  setWeeklyTargetDays(days: number): void {
    const cleanDays = Math.max(1, Math.min(7, Number(days) || 3));
    if (cleanDays === this._state().weeklyTargetDays) return;
    this.updateState(s => ({
      ...s,
      weeklyTargetDays: cleanDays,
      auditLog: [
        {
          id: `a-${Date.now()}`,
          author: 'Laura Martínez',
          authorRole: 'client',
          action: `Actualizó su disponibilidad semanal a ${cleanDays} días/semana`,
          date: 'Ahora mismo',
          reason: cleanDays > s.sessions.length
            ? `Queda(n) ${cleanDays - s.sessions.length} día(s) disponible(s) para que el entrenador asigne nueva sesión.`
            : 'Ajuste de disponibilidad desde Perfil.',
        },
        ...s.auditLog,
      ],
    }));
  }

  toggleSessionStatus(sessionId: string): void {
    this.updateState(s => ({
      ...s,
      sessions: s.sessions.map(sess =>
        sess.id === sessionId
          ? { ...sess, status: sess.status === 'completed' ? 'pending' : 'completed' }
          : sess,
      ),
    }));
  }

  submitCheckIn(entry: Omit<CheckInEntry, 'id' | 'date'>): void {
    const newEntry: CheckInEntry = {
      ...entry,
      id: `ci-${Date.now()}`,
      date: 'Ahora mismo',
    };
    this.updateState(s => ({
      ...s,
      checkIns: [newEntry, ...s.checkIns],
      auditLog: [
        {
          id: `a-${Date.now()}`,
          author: 'Laura Martínez',
          authorRole: 'client',
          action: `Registró check-in semanal (Energía ${entry.energy}/5, Sueño ${entry.sleep}/5)`,
          date: 'Ahora mismo',
          reason: entry.barriers || 'Sin barreras adicionales reportadas.',
        },
        ...s.auditLog,
      ],
    }));
  }

  createProposal(
    authorRole: 'trainer' | 'nutritionist',
    targetSummary: string,
    reason: string,
  ): void {
    const author = authorRole === 'trainer' ? 'Marcos Vargas' : 'Raquel Gómez';
    const domain = authorRole === 'trainer' ? 'Actividad Física' : 'Nutrición';
    const proposal: ChangeProposal = {
      id: `prop-${Date.now()}`,
      author,
      authorRole,
      domain,
      targetSummary: targetSummary.trim(),
      reason: reason.trim(),
      status: 'pending',
      createdAt: 'Ahora mismo',
    };

    this.updateState(s => ({
      ...s,
      planStatus: 'pending_approval',
      proposals: [proposal, ...s.proposals],
      auditLog: [
        {
          id: `a-${Date.now()}`,
          author,
          authorRole,
          action: `Propuso ajuste en ${domain}: ${targetSummary.trim()}`,
          date: 'Ahora mismo',
          reason: reason.trim(),
        },
        ...s.auditLog,
      ],
    }));
  }

  decideProposal(proposalId: string, decision: 'accepted' | 'rejected', comment?: string): void {
    this.updateState(s => {
      const target = s.proposals.find(p => p.id === proposalId);
      const updatedProposals = s.proposals.map(p =>
        p.id === proposalId ? { ...p, status: decision, clientComment: comment?.trim() || undefined } : p,
      );
      const stillPending = updatedProposals.some(p => p.status === 'pending');

      // If trainer proposal accepted, reflect note in sessions
      const updatedSessions =
        decision === 'accepted' && target?.authorRole === 'trainer'
          ? [
              ...s.sessions,
              {
                id: `w-${Date.now()}`,
                day: 'Ajuste acordado',
                title: target.targetSummary,
                duration: 'Adaptado',
                type: 'Consenso',
                status: 'planned' as const,
                notes: target.reason,
              },
            ]
          : s.sessions;

      const updatedNutrition =
        decision === 'accepted' && target?.authorRole === 'nutritionist'
          ? [
              ...s.nutrition,
              {
                id: `n-${Date.now()}`,
                meal: 'Pauta ajustada por consenso',
                timeWindow: 'Según planificación',
                description: target.targetSummary,
                macronutrients: 'Sincronizado con carga física',
                advice: target.reason,
              },
            ]
          : s.nutrition;

      return {
        ...s,
        planStatus: stillPending ? 'pending_approval' : 'active',
        proposals: updatedProposals,
        sessions: updatedSessions,
        nutrition: updatedNutrition,
        auditLog: [
          {
            id: `a-${Date.now()}`,
            author: 'Laura Martínez',
            authorRole: 'client',
            action: `${decision === 'accepted' ? 'Aprobó' : 'Solicitó revisión de'}: ${target?.targetSummary ?? 'propuesta'}`,
            date: 'Ahora mismo',
            reason: comment?.trim() || (decision === 'accepted' ? 'Confirmado por consenso.' : 'Requiere ajuste adicional.'),
          },
          ...s.auditLog,
        ],
      };
    });
  }

  resetDemo(): void {
    localStorage.removeItem(this.currentKey);
    this._state.set(structuredClone(INITIAL_STATE));
  }

  private updateState(updater: (prev: MvpState) => MvpState): void {
    const next = updater(this._state());
    this._state.set(next);
    try {
      localStorage.setItem(this.currentKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  private loadForKey(key: string, userName?: string): MvpState {
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as MvpState;
    } catch {
      // Fallback
    }
    if (key.includes('-user-') && userName) {
      const fresh = structuredClone(INITIAL_STATE);
      fresh.sessions = fresh.sessions.map(s => ({ ...s, status: 'planned' as const }));
      fresh.proposals = [];
      fresh.checkIns = [];
      fresh.auditLog = [
        {
          id: `a-init-${Date.now()}`,
          author: userName,
          authorRole: 'client',
          action: 'Creó su espacio personal de acompañamiento en Acros Fit',
          date: 'Ahora mismo',
          reason: 'Alta de nuevo perfil independiente.',
        },
      ];
      return fresh;
    }
    return structuredClone(INITIAL_STATE);
  }
}
