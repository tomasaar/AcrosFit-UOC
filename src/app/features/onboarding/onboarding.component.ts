import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { API_BASE, AuthService } from '../../core/services/auth';
import { CoordinationService } from '../../core/services/coordination.service';

export interface OnboardingData {
  goal: string;
  weeklyDays: number;
  timeSlot: string;
  workContext: string;
  trainingPlace: string;
  dietPreference: string;
  sensitivities: string;
  consentSharing: boolean;
  consentPrivacy: boolean;
}

@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './onboarding.component.html',
  styleUrl: './onboarding.component.scss',
})
export class OnboardingComponent {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly coordSvc = inject(CoordinationService);
  protected readonly authSvc = inject(AuthService);

  // Paso actual (1 a 5)
  protected readonly currentStep = signal(1);
  protected readonly totalSteps = 5;

  // Estado del formulario de onboarding
  protected readonly form = signal<OnboardingData>({
    goal: 'energy',
    weeklyDays: 3,
    timeSlot: 'afternoon',
    workContext: 'hybrid',
    trainingPlace: 'hybrid',
    dietPreference: 'mediterranean',
    sensitivities: '',
    consentSharing: true,
    consentPrivacy: true,
  });

  // Estado de envío
  protected readonly isSubmitting = signal(false);

  private initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase() || 'AF';
  }

  private computeAffinity(specialty: string | null | undefined, clientSignals: string[]): number {
    if (!specialty) return 0;
    const norm = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const spec = norm(specialty);
    const tokens = norm(clientSignals.join(' '))
      .split(/[\s,.;:/()_-]+/)
      .filter(t => t.length >= 4);
    const matches = tokens.filter(t => spec.includes(t)).length;
    if (matches >= 2) return 95;
    if (matches === 1) return 86;
    return 74;
  }

  protected readonly proposedTrainer = computed(() => {
    const name = this.coordSvc.state().trainerName || 'Sin entrenador asignado';
    const hasTrainer = !!this.coordSvc.state().trainerName;
    const specialty = this.coordSvc.state().trainerSpecialty || 'Especialista en actividad física adaptada al perfil.';
    const f = this.form();
    const affinity = hasTrainer
      ? this.computeAffinity(this.coordSvc.state().trainerSpecialty, [f.goal, f.workContext, f.trainingPlace])
      : 0;
    return { name, specialty, affinity, hasTrainer, initials: hasTrainer ? this.initials(name) : 'EN' };
  });

  protected readonly proposedNutritionist = computed(() => {
    const name = this.coordSvc.state().nutritionistName || 'Sin nutricionista asignado';
    const hasNutritionist = !!this.coordSvc.state().nutritionistName;
    const specialty = this.coordSvc.state().nutritionistSpecialty || 'Especialista en nutrición deportiva y hábitos sostenibles.';
    const f = this.form();
    const affinity = hasNutritionist
      ? this.computeAffinity(this.coordSvc.state().nutritionistSpecialty, [f.goal, f.dietPreference, f.sensitivities])
      : 0;
    return { name, specialty, affinity, hasNutritionist, initials: hasNutritionist ? this.initials(name) : 'NU' };
  });

  setGoal(val: string): void {
    this.form.update(f => ({ ...f, goal: val }));
  }

  setWeeklyDays(days: number): void {
    this.form.update(f => ({ ...f, weeklyDays: days }));
  }

  setTimeSlot(slot: string): void {
    this.form.update(f => ({ ...f, timeSlot: slot }));
  }

  setWorkContext(ctx: string): void {
    this.form.update(f => ({ ...f, workContext: ctx }));
  }

  setTrainingPlace(place: string): void {
    this.form.update(f => ({ ...f, trainingPlace: place }));
  }

  setDietPreference(diet: string): void {
    this.form.update(f => ({ ...f, dietPreference: diet }));
  }

  nextStep(): void {
    if (this.currentStep() < this.totalSteps) {
      this.currentStep.update(s => s + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  prevStep(): void {
    if (this.currentStep() > 1) {
      this.currentStep.update(s => s - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  finishOnboarding(): void {
    this.isSubmitting.set(true);
    this.http.post(`${API_BASE}/mvp/onboarding`, this.form()).subscribe({
      next: () => {
        this.coordSvc.loadState();
        this.isSubmitting.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.isSubmitting.set(false);
      },
    });
  }
}