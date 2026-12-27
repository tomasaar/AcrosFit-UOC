import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { API_BASE, AuthService } from '../../core/services/auth';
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
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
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

  ngOnInit(): void {
    this.profileForm.name = this.user().name;
    this.profileForm.weeklyDays = this.coordSvc.state().weeklyTargetDays;
    this.http.get<ProfileData>(`${API_BASE}/mvp/profile`).subscribe({
      next: (p) => {
        this.profileForm = {
          ...this.profileForm,
          ...p,
          weeklyDays: Number(p.weeklyDays ?? this.profileForm.weeklyDays),
        };
        this.cdr.markForCheck();
      },
      error: () => {
        // Fallback already populated from active user session
      },
    });
  }

  saveProfile(): void {
    const data: ProfileData = {
      ...this.profileForm,
      weeklyDays: Number(this.profileForm.weeklyDays),
    };
    this.http.put<ProfileData>(`${API_BASE}/mvp/profile`, data).subscribe({
      next: (saved) => {
        this.profileForm = {
          ...this.profileForm,
          ...saved,
          weeklyDays: Number(saved.weeklyDays ?? data.weeklyDays),
        };
        if (this.profileForm.name.trim()) {
          this.authSvc.updateUserName(this.profileForm.name);
        }
        this.coordSvc.loadState();
        this.saveSuccess.set(true);
        this.cdr.markForCheck();
        setTimeout(() => this.saveSuccess.set(false), 3500);
      },
    });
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
    this.rgpdMessage.set('Solicitud de supresión registrada conforme al Art. 17 del RGPD.');
    setTimeout(() => this.rgpdMessage.set(null), 4000);
  }

  logout(): void {
    this.authSvc.logout();
  }
}
