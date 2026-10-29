import { Component, inject } from '@angular/core';
import { ThemeService } from '../../../core/services/theme';

@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  template: `
    <button
      type="button"
      class="theme-toggle"
      [attr.aria-label]="theme() === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'"
      (click)="svc.toggle()">
      {{ theme() === 'dark' ? '☀️' : '🌙' }}
    </button>
  `,
  styles: [`
    .theme-toggle {
      background: transparent;
      border: 1px solid var(--border-default);
      border-radius: 8px;
      padding: 0.4rem 0.6rem;
      font-size: 1rem;
      color: var(--text-primary);
      transition: background 0.2s ease;
    }
    .theme-toggle:hover { background: var(--bg-hover); }
  `]
})
export class ThemeToggleComponent {
  protected readonly svc = inject(ThemeService);
  protected readonly theme = this.svc.theme;
}