import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/services/auth';
import { CoordinationService, MvpRole } from '../../core/services/coordination.service';

export interface CheckInModel {
  energy: number;
  sleep: number;
  stress: 'low' | 'medium' | 'high';
  barriers: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class DashboardComponent {
  protected readonly authSvc = inject(AuthService);
  protected readonly coordSvc = inject(CoordinationService);

  // Solo el Usuario Maestro (admin) puede conmutar perspectivas en vivo
  readonly isMasterAdmin = computed(() => this.authSvc.user()?.role === 'admin');
  protected readonly activeRoleOverride = signal<MvpRole | null>(null);

  readonly activeRole = computed<MvpRole>(() => {
    const userRole = this.authSvc.user()?.role;
    if (userRole === 'admin') {
      return this.activeRoleOverride() ?? 'client';
    }
    if (userRole === 'trainer' || userRole === 'nutritionist' || userRole === 'client') {
      return userRole;
    }
    return 'client';
  });

  readonly currentUser = computed(() => {
    const r = this.activeRole();
    const user = this.authSvc.user();
    const initials = (n: string) =>
      n.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || 'AF';
    if (r === 'trainer') {
      const name = user?.role === 'trainer' && user?.name ? user.name : this.trainerDisplayName();
      return {
        name,
        role: 'trainer' as MvpRole,
        roleLabel: 'Entrenador Personal',
        avatarInitial: initials(name),
      };
    }
    if (r === 'nutritionist') {
      const name = user?.role === 'nutritionist' && user?.name ? user.name : this.nutritionistDisplayName();
      return {
        name,
        role: 'nutritionist' as MvpRole,
        roleLabel: 'Dietista-Nutricionista',
        avatarInitial: initials(name),
      };
    }
    const name = user?.role === 'client' && user?.name ? user.name : this.clientDisplayName();
    return {
      name,
      role: 'client' as MvpRole,
      roleLabel: 'Persona Asesorada',
      avatarInitial: initials(name),
    };
  });

  // Estado compartido desde CoordinationService
  protected readonly state = this.coordSvc.state;
  protected readonly clientDisplayName = computed(
    () => this.state().clientName || (this.authSvc.user()?.role === 'client' ? this.authSvc.user()?.name : undefined) || 'Sin cliente asignado',
  );
  protected readonly trainerDisplayName = computed(
    () => this.state().trainerName || (this.authSvc.user()?.role === 'trainer' ? this.authSvc.user()?.name : undefined) || 'Sin entrenador asignado',
  );
  protected readonly nutritionistDisplayName = computed(
    () => this.state().nutritionistName || (this.authSvc.user()?.role === 'nutritionist' ? this.authSvc.user()?.name : undefined) || 'Sin nutricionista asignado',
  );
  protected readonly clientFirstName = computed(() =>
    this.state().clientName ? this.state().clientName!.split(' ')[0] : 'la persona asesorada',
  );
  protected readonly workouts = computed(() => this.state().sessions);
  protected readonly nutritionPlans = computed(() => this.state().nutrition);
  protected readonly auditLogs = computed(() => this.state().auditLog);
  protected readonly pendingProposals = this.coordSvc.pendingProposals;
  protected readonly rejectedForRole = computed(() => {
    const r = this.activeRole();
    if (r === 'client') return [];
    return this.state().proposals.filter(p => p.status === 'rejected' && p.authorRole === r);
  });
  protected readonly latestCheckIn = this.coordSvc.latestCheckIn;
  protected readonly completedCount = this.coordSvc.completedSessionsCount;
  protected readonly unassignedDays = computed(() =>
    Math.max(0, (this.state().weeklyTargetDays ?? 3) - this.workouts().length),
  );

  protected readonly activeTab = signal<'workout' | 'nutrition' | 'audit' | 'admin-users'>(
    this.authSvc.user()?.role === 'admin'
      ? 'admin-users'
      : this.authSvc.user()?.role === 'nutritionist'
        ? 'nutrition'
        : 'workout',
  );
  protected readonly adminUsers = this.coordSvc.adminUsers;
  protected readonly userRoleFilter = signal<'all' | 'client' | 'trainer' | 'nutritionist'>('all');
  protected readonly filteredAdminUsers = computed(() => {
    const f = this.userRoleFilter();
    const all = this.adminUsers();
    return f === 'all' ? all : all.filter(u => u.role === f);
  });
  protected readonly confirmDeleteId = signal<string | null>(null);

  // Check-in modal (Persona asesorada)
  protected readonly checkInModalOpen = signal(false);
  protected readonly checkInSubmitted = signal(false);
  protected readonly newCheckIn = signal<CheckInModel>({
    energy: 4,
    sleep: 4,
    stress: 'medium',
    barriers: '',
  });

  // Comentario opcional de Laura al responder una propuesta
  protected readonly proposalComment = signal('');

  // Formulario profesional (Entrenador / Nutricionista) para proponer ajuste
  protected readonly proposalTarget = signal('');
  protected readonly proposalReason = signal('');
  protected readonly proposalSentBanner = signal(false);

  protected readonly team = computed(() => {
    const initials = (n: string) =>
      n.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || 'AF';
    const trainerName = this.trainerDisplayName();
    const nutritionistName = this.nutritionistDisplayName();
    return {
      trainer: {
        name: trainerName,
        role: 'Entrenador Personal Colegiado',
        specialty: this.state().trainerSpecialty || 'Actividad física adaptada al perfil',
        avatar: initials(trainerName),
        lastCoordination: 'Hoy, 10:15',
        activeStatus: 'Sincronizado',
      },
      nutritionist: {
        name: nutritionistName,
        role: 'Dietista-Nutricionista',
        specialty: this.state().nutritionistSpecialty || 'Nutrición coordinada con el entrenamiento',
        avatar: initials(nutritionistName),
        lastCoordination: 'Ayer, 18:30',
        activeStatus: 'Sincronizada',
      },
    };
  });

  switchRole(role: MvpRole): void {
    if (!this.isMasterAdmin()) return;
    this.activeRoleOverride.set(role);
    this.proposalSentBanner.set(false);
    if (role === 'nutritionist') this.activeTab.set('nutrition');
    else if (role === 'trainer') this.activeTab.set('workout');
  }

  confirmTeamAssignment(): void {
    this.coordSvc.acceptTeam();
  }

  approveProposal(id: string): void {
    this.coordSvc.decideProposal(id, 'accepted', this.proposalComment());
    this.proposalComment.set('');
  }

  rejectProposal(id: string): void {
    this.coordSvc.decideProposal(id, 'rejected', this.proposalComment() || 'Prefiero ajustar la intensidad/horario.');
    this.proposalComment.set('');
  }

  // Constructor estructurado (Entrenador: Día/Tipo/Duración | Nutricionista: Toma/Horario/Macros)
  protected readonly workoutDay = signal('Lunes');
  protected readonly workoutType = signal('Fuerza');
  protected readonly workoutDuration = signal('45 min');
  protected readonly mealSlot = signal('Comida principal');
  protected readonly mealTimeWindow = signal('14:00 – 15:00');
  protected readonly mealMacros = signal('520 kcal · 35g P · 48g HC · 18g G');

  protected readonly builderChips = computed(() => {
    if (this.activeRole() === 'trainer') {
      return [
        'Sentadilla goblet 3x12',
        'Press con mancuernas 3x10',
        'Remo en suspensión 3x12',
        'Plancha core 3x45s',
        'Rodaje continuo RPE 6/10',
        'Movilidad torácica y cadera 15 min',
      ];
    }
    return [
      'Tostada integral + aceite de oliva + 2 huevos',
      'Porridge avena sin lactosa + frutos rojos',
      'Salmón a la plancha + quinoa + brócoli',
      'Lubina al horno + patata asada + judías',
      'Crema de calabaza + pollo a la plancha',
      'Yogur proteico natural + nueces',
    ];
  });

  appendBuilderItem(item: string): void {
    const cur = this.proposalTarget().trim();
    this.proposalTarget.set(cur ? `${cur} + ${item}` : item);
  }

  submitProfessionalProposal(): void {
    const role = this.activeRole();
    if (role === 'client') return;
    const summary = this.proposalTarget().trim();
    const reason = this.proposalReason().trim();
    if (!summary || !reason) return;

    const meta =
      role === 'trainer'
        ? { day: this.workoutDay(), type: this.workoutType(), duration: this.workoutDuration() }
        : { meal: this.mealSlot(), timeWindow: this.mealTimeWindow(), macros: this.mealMacros() };

    this.coordSvc.createProposal(role, summary, `[META:${JSON.stringify(meta)}] ${reason}`);
    this.proposalTarget.set('');
    this.proposalReason.set('');
    this.proposalSentBanner.set(true);
    setTimeout(() => this.proposalSentBanner.set(false), 3000);
  }

  openCheckIn(): void {
    this.checkInSubmitted.set(false);
    this.checkInModalOpen.set(true);
  }

  closeCheckIn(): void {
    this.checkInModalOpen.set(false);
  }

  submitCheckIn(): void {
    const ci = this.newCheckIn();
    this.coordSvc.submitCheckIn({
      energy: ci.energy,
      sleep: ci.sleep,
      stress: ci.stress,
      barriers: ci.barriers.trim(),
    });
    this.checkInSubmitted.set(true);
    setTimeout(() => this.closeCheckIn(), 1400);
  }

  toggleSession(sessionId: string): void {
    this.coordSvc.toggleSessionStatus(sessionId);
  }

  openAdminUsersTab(): void {
    this.activeTab.set('admin-users');
    this.coordSvc.loadAdminUsers();
  }

  toggleBlockAdminUser(userId: string): void {
    this.coordSvc.toggleBlockUser(userId);
  }

  requestDeleteAdminUser(userId: string): void {
    this.confirmDeleteId.set(userId);
  }

  cancelDeleteAdminUser(): void {
    this.confirmDeleteId.set(null);
  }

  confirmDeleteAdminUser(userId: string): void {
    this.confirmDeleteId.set(null);
    this.coordSvc.deleteAdminUser(userId);
  }

  selectAssignedClient(clientId: string): void {
    this.coordSvc.selectClient(clientId);
  }

  protected readonly onboardingSummary = computed(() => {
    const ob = this.state().clientOnboarding;
    if (!ob) return null;
    const mapGoal: Record<string, string> = {
      energy: 'Más energía y vitalidad',
      strength: 'Ganar fuerza y tono muscular',
      running: 'Carrera y resistencia cardiovascular',
      habits: 'Hábitos saludables y control del estrés',
    };
    const mapTime: Record<string, string> = {
      morning: 'Mañana',
      afternoon: 'Tarde',
      evening: 'Noche',
    };
    const mapPlace: Record<string, string> = {
      home: 'En casa',
      gym: 'Gimnasio',
      outdoor: 'Al aire libre',
      hybrid: 'Híbrido (casa + gimnasio)',
    };
    const mapWork: Record<string, string> = {
      sedentary: 'Trabajo sedentario / oficina',
      hybrid: 'Jornada híbrida',
      active: 'Trabajo activo / físico',
    };
    const mapDiet: Record<string, string> = {
      mediterranean: 'Dieta mediterránea',
      vegetarian: 'Vegetariana',
      vegan: 'Vegana / plant-based',
      flexible: 'Flexible y equilibrada',
    };
    return {
      goal: ob.goal ? (mapGoal[ob.goal] ?? ob.goal) : null,
      weeklyDays: ob.weeklyDays,
      timeSlot: ob.timeSlot ? (mapTime[ob.timeSlot] ?? ob.timeSlot) : null,
      trainingPlace: ob.trainingPlace ? (mapPlace[ob.trainingPlace] ?? ob.trainingPlace) : null,
      workContext: ob.workContext ? (mapWork[ob.workContext] ?? ob.workContext) : null,
      dietPreference: ob.dietPreference ? (mapDiet[ob.dietPreference] ?? ob.dietPreference) : null,
      sensitivities: ob.sensitivities,
    };
  });

  protected readonly proposalPresets = computed(() => {
    if (this.activeRole() === 'trainer') {
      return [
        {
          label: 'Fuerza funcional 45 min',
          target: 'Añadir sesión de Fuerza Funcional + Core (45 min)',
          reason: 'Adaptada al objetivo principal y disponibilidad semanal del asesorado.',
        },
        {
          label: 'Cardio + Movilidad 35 min',
          target: 'Añadir sesión de Cardio Progresivo + Movilidad (35 min, RPE 6/10)',
          reason: 'Mejora cardiovascular sin sobrecarga articular ni fatiga excesiva.',
        },
        {
          label: 'Descarga / Técnica 30 min',
          target: 'Ajustar sesión a 30 min de técnica y descarga activa',
          reason: 'Reducción preventiva de carga ante nivel de estrés o fatiga reportada.',
        },
      ];
    }
    return [
      {
        label: 'Desayuno energético',
        target: 'Pauta de Desayuno energético (08:00): tostada integral, huevo y fruta',
        reason: 'Estabilidad glucémica y energía sostenida al inicio de la jornada.',
      },
      {
        label: 'Comida peri-entreno',
        target: 'Comida equilibrada peri-entreno: proteína magra, quinoa y verduras',
        reason: 'Sincronizada con el horario de entrenamiento y carga semanal.',
      },
      {
        label: 'Cena ligera recuperadora',
        target: 'Cena ligera recuperadora: crema vegetal con yogur proteico y nueces',
        reason: 'Digestión suave para optimizar el descanso nocturno.',
      },
      {
        label: 'Menú sin gluten / lactosa',
        target: 'Pauta adaptada 100% libre de gluten y lactosa en todas las tomas',
        reason: 'Adaptación clínica a las sensibilidades declaradas por el asesorado.',
      },
    ];
  });

  applyProposalPreset(target: string, reason: string): void {
    this.proposalTarget.set(target);
    this.proposalReason.set(reason);
  }
}
