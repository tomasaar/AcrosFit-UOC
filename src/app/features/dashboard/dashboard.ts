import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/services/auth';

export interface CheckInModel {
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

export interface AuditEvent {
  id: string;
  author: string;
  authorRole: 'client' | 'trainer' | 'nutritionist';
  action: string;
  date: string;
  reason?: string;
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

  // Perfil actual o demostración (Laura)
  readonly currentUser = computed(() => {
    const user = this.authSvc.user();
    return {
      name: user?.name || (user?.email ? user.email.split('@')[0] : 'Laura Martínez'),
      role: user?.role || 'client',
      email: user?.email || 'laura.martinez@ejemplo.es',
      avatarInitial: (user?.name || user?.email || 'L')[0].toUpperCase(),
    };
  });

  // Pestaña activa
  protected readonly activeTab = signal<'workout' | 'nutrition' | 'audit'>('workout');

  // Estado del modal/formulario de Check-in contextual
  protected readonly checkInModalOpen = signal(false);
  protected readonly checkInSubmitted = signal(false);

  protected readonly newCheckIn = signal<CheckInModel>({
    energy: 4,
    sleep: 4,
    stress: 'medium',
    barriers: '',
  });

  // Equipo asignado (Tripartito)
  protected readonly team = signal({
    trainer: {
      name: 'Marcos Vargas',
      role: 'Entrenador Personal Colegiado',
      specialty: 'Fuerza adaptada y carrera progresiva',
      avatar: 'MV',
      lastCoordination: 'Ayer a las 18:30',
      activeStatus: 'Sincronizado',
    },
    nutritionist: {
      name: 'Elena Rodríguez',
      role: 'Dietista-Nutricionista',
      specialty: 'Nutrición deportiva y flexibilidad metabólica',
      avatar: 'ER',
      lastCoordination: 'Ayer a las 18:30',
      activeStatus: 'Sincronizada',
    },
  });

  // Plan de Actividad Física
  protected readonly workouts = signal<ActivitySession[]>([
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
      title: 'Carrera Continua en Zona 2 + Movilidad',
      duration: '35 min',
      type: 'Resistencia',
      status: 'pending',
      notes: 'Reducido de 45 a 35 min por Marcos tras reporte de cansancio laboral.',
    },
    {
      id: 'w3',
      day: 'Viernes',
      title: 'Fuerza: Tren Inferior y Estabilidad Lumbo-Pélvica',
      duration: '40 min',
      type: 'Fuerza',
      status: 'planned',
      notes: 'Priorizar técnica de sentadilla frontal y peso muerto rumano.',
    },
    {
      id: 'w4',
      day: 'Domingo',
      title: 'Caminata Activa en Naturaleza / Recuperación',
      duration: '60 min',
      type: 'Recuperación',
      status: 'planned',
      notes: 'Ritmo conversacional suave, sin exigencia de pulsaciones.',
    },
  ]);

  // Plan de Nutrición Coordinado
  protected readonly nutritionPlans = signal<NutritionItem[]>([
    {
      id: 'n1',
      meal: 'Desayuno Contextual',
      timeWindow: '08:00 - 08:30',
      description: 'Copos de avena integral con frutos rojos, semillas de chía y yogur griego o kéfir.',
      macronutrients: '420 kcal · 24g Proteína · 52g Carbohidratos · 14g Grasas',
      advice: 'Energía sostenida para evitar picos y bajadas en tu jornada matinal.',
    },
    {
      id: 'n2',
      meal: 'Almuerzo Equilibrado',
      timeWindow: '13:30 - 14:15',
      description: 'Bowl de quinoa con salmón a la plancha (o tofu), brócoli al vapor y AOVE.',
      macronutrients: '580 kcal · 36g Proteína · 48g Carbohidratos · 22g Grasas',
      advice: 'Días de carrera: añade 30g extra de boniato cocido.',
    },
    {
      id: 'n3',
      meal: 'Colación Peri-Entreno (Sincronizada con Marcos)',
      timeWindow: '17:30 (1h antes)',
      description: 'Plátano maduro con un puñado de almendras tostadas y agua mineral.',
      macronutrients: '210 kcal · 5g Proteína · 32g Carbohidratos · 8g Grasas',
      advice: 'Acordado entre Elena y Marcos: digestión rápida antes de la carrera.',
    },
    {
      id: 'n4',
      meal: 'Cena Ligera de Recuperación',
      timeWindow: '21:00 - 21:45',
      description: 'Crema de calabaza y zanahoria con semillas de calabaza + tortilla de 2 huevos con espinacas.',
      macronutrients: '410 kcal · 26g Proteína · 24g Carbohidratos · 20g Grasas',
      advice: 'Favorece síntesis proteica nocturna y descanso reparador sin pesadez.',
    },
  ]);

  // Historial de Decisiones y Trazabilidad (Auditoría contextual)
  protected readonly auditLogs = signal<AuditEvent[]>([
    {
      id: 'a1',
      author: 'Elena Rodríguez',
      authorRole: 'nutritionist',
      action: 'Ajustó la colación pre-entreno a hidratos de absorción rápida',
      date: '26 Oct 2026, 18:32',
      reason: 'Laura reportó sensación de pesadez gástrica al correr a las 18:30h.',
    },
    {
      id: 'a2',
      author: 'Marcos Vargas',
      authorRole: 'trainer',
      action: 'Redujo el volumen de carrera miércoles de 45 a 35 min',
      date: '25 Oct 2026, 17:15',
      reason: 'Consenso con Laura para respetar recuperación por semana de alta carga laboral.',
    },
    {
      id: 'a3',
      author: 'Laura Martínez',
      authorRole: 'client',
      action: 'Aceptó propuesta conjunta de adaptación semanal #4',
      date: '25 Oct 2026, 20:04',
      reason: 'Validado por la persona tras revisar las notas del equipo.',
    },
    {
      id: 'a4',
      author: 'Laura Martínez',
      authorRole: 'client',
      action: 'Completó Check-in semanal #3 (Sensaciones y Adherencia: 85%)',
      date: '23 Oct 2026, 21:10',
      reason: 'Reportó fatiga muscular el jueves y cambios en horarios de cena.',
    },
  ]);

  openCheckIn(): void {
    this.checkInSubmitted.set(false);
    this.checkInModalOpen.set(true);
  }

  closeCheckIn(): void {
    this.checkInModalOpen.set(false);
  }

  submitCheckIn(): void {
    const checkin = this.newCheckIn();
    const newLog: AuditEvent = {
      id: 'a' + Date.now(),
      author: this.currentUser().name,
      authorRole: 'client',
      action: `Envió nuevo Check-in contextual (Energía: ${checkin.energy}/5, Descanso: ${checkin.sleep}/5)`,
      date: 'Hoy, ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      reason: checkin.barriers ? `Barreras reportadas: "${checkin.barriers}"` : 'Sin barreras declaradas.',
    };

    this.auditLogs.update(logs => [newLog, ...logs]);
    this.checkInSubmitted.set(true);

    setTimeout(() => {
      this.closeCheckIn();
    }, 1500);
  }

  toggleSession(session: ActivitySession): void {
    this.workouts.update(list =>
      list.map(s => {
        if (s.id === session.id) {
          const nextStatus = s.status === 'completed' ? 'pending' : 'completed';
          return { ...s, status: nextStatus };
        }
        return s;
      })
    );
  }
}