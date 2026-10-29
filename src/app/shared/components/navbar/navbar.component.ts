import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';
import { LucideAngularModule } from 'lucide-angular';
import { ThemeService } from '../../../core/services/theme';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, LucideAngularModule],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
})
export class NavbarComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly themeSvc = inject(ThemeService);
  protected readonly authSvc  = inject(AuthService);

  protected readonly sidebarOpen = signal(false);
  protected readonly theme = this.themeSvc.theme;

  @ViewChild('sidebarRef') private sidebarRef?: ElementRef<HTMLElement>;

  constructor() {
    this.router.events
      .pipe(
        filter(e => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.closeSidebar());

    effect(() => {
      document.body.style.overflow = this.sidebarOpen() ? 'hidden' : '';
    });
  }

  toggleSidebar(): void { this.sidebarOpen.update(v => !v); }
  closeSidebar(): void { this.sidebarOpen.set(false); }
  toggleTheme(): void { this.themeSvc.toggle(); }

  logout(): void {
    this.authSvc.logout();
    this.closeSidebar();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.sidebarOpen()) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;
    const insideSidebar = this.sidebarRef?.nativeElement.contains(target);
    const clickedToggle = target.closest('.sidebar-toggle-btn');
    if (!insideSidebar && !clickedToggle) this.closeSidebar();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void { this.closeSidebar(); }
}