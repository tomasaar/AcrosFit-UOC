import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/services/auth';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {
  protected readonly authSvc = inject(AuthService);

  readonly user = computed(() => {
    const u = this.authSvc.user();
    return {
      name: u?.name || (u?.email ? u.email.split('@')[0] : 'Laura Martínez'),
      email: u?.email || 'laura.martinez@ejemplo.es',
      role: u?.role || 'client',
      initial: (u?.name || u?.email || 'L')[0].toUpperCase(),
    };
  });

  // Preferencias editables
  protected readonly profileForm = signal({
    phone: '+34 612 345 678',
    city: 'Barcelona',
    weeklyDays: 3,
    sensitivities: 'Intolerancia leve a la lactosa',
    consentSharing: true,
    consentAnalytics: false,
  });

  protected readonly saveSuccess = signal(false);

  saveProfile(): void {
    this.saveSuccess.set(true);
    setTimeout(() => {
      this.saveSuccess.set(false);
    }, 2500);
  }

  logout(): void {
    this.authSvc.logout();
  }
}