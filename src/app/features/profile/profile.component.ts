import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/services/auth';
import { CoordinationService } from '../../core/services/coordination.service';

export interface ProfileData {
  name: string;
  phone: string;
  city: string;
  weeklyDays: number;
  sensitivities: string;
  consentSharing: boolean;
  consentAnalytics: boolean;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  protected readonly authSvc = inject(AuthService);
  private readonly coordSvc = inject(CoordinationService);

  readonly user = computed(() => {
    const u = this.authSvc.user();
    return {
      id: u?.id || 'default',
      name: u?.name || (u?.email ? u.email.split('@')[0] : 'Laura Martínez'),
      email: u?.email || 'laura@acrosfit.es',
      role: u?.role || 'client',
      initial: (u?.name || u?.email || 'L')[0].toUpperCase(),
    };
  });

  protected profileForm: ProfileData = {
    name: 'Laura Martínez',
    phone: '+34 612 345 678',
    city: 'Barcelona',
    weeklyDays: 3,
    sensitivities: 'Intolerancia leve a la lactosa',
    consentSharing: true,
    consentAnalytics: false,
  };

  protected readonly saveSuccess = signal(false);
  protected readonly rgpdMessage = signal<string | null>(null);

  private get storageKey(): string {
    return `acros-fit-profile-${this.user().id}`;
  }

  ngOnInit(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProfileData>;
        this.profileForm = {
          ...this.profileForm,
          ...parsed,
          weeklyDays: Number(parsed.weeklyDays ?? this.profileForm.weeklyDays),
        };
        return;
      }
    } catch { /* ignore */ }
    this.profileForm.name = this.user().name;
    this.profileForm.weeklyDays = this.coordSvc.state().weeklyTargetDays;
  }

  saveProfile(): void {
    const data: ProfileData = {
      ...this.profileForm,
      weeklyDays: Number(this.profileForm.weeklyDays),
    };
    this.profileForm = data;
    localStorage.setItem(this.storageKey, JSON.stringify(data));
    this.coordSvc.setWeeklyTargetDays(data.weeklyDays);
    if (data.name.trim()) {
      this.authSvc.updateUserName(data.name);
    }
    this.saveSuccess.set(true);
    setTimeout(() => this.saveSuccess.set(false), 3500);
  }

  exportMyData(): void {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      account: this.user(),
      profile: this.profileForm,
      coordinationState: this.coordSvc.state(),
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'acros-fit-portabilidad-datos.json';
    a.click();
    URL.revokeObjectURL(url);
    this.rgpdMessage.set('Copia de tus datos descargada en formato JSON (Portabilidad RGPD).');
    setTimeout(() => this.rgpdMessage.set(null), 4000);
  }

  requestErasure(): void {
    localStorage.removeItem(this.storageKey);
    this.rgpdMessage.set('Solicitud de supresión registrada conforme al Art. 17 del RGPD.');
    setTimeout(() => this.rgpdMessage.set(null), 4000);
  }

  logout(): void {
    this.authSvc.logout();
  }
}
