import {
  Component,
  DestroyRef,
  HostListener,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { DomSanitizer, SafeStyle } from '@angular/platform-browser';
import { ThemeService } from '../../core/services/theme';

interface Slide {
  id: number;
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaLink: string;
  ctaFragment?: string;
  background: string;
}

interface Highlight {
  id: number;
  eyebrow: string;
  title: string;
  description: string;
  image: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, LucideAngularModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent {
  private readonly themeSvc = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly theme = this.themeSvc.theme;

  protected readonly slides = signal<Slide[]>([
    {
      id: 0,
      eyebrow: 'Acompañamiento contextual',
      title: 'Tu rutina, tu plan, tus profesionales.',
      description:
        'Comparte objetivos, preferencias y disponibilidad. Acros Fit propone profesionales elegibles y coordina una propuesta de acompañamiento realista.',
      ctaLabel: 'Comenzar onboarding',
      ctaLink: '/onboarding',
      background: '/banner1.png',
    },
    {
      id: 1,
      eyebrow: 'Coordinación entre perfiles',
      title: 'Entrenamiento y nutrición, en el mismo espacio.',
      description:
        'Entrenadores y profesionales de nutrición coordinan aportaciones sobre una misma información, sin duplicar tareas ni invadir responsabilidades.',
      ctaLabel: 'Cómo funciona',
      ctaLink: '/',
      ctaFragment: 'how-it-works',
      background: '/banner2.jpg',
    },
    {
      id: 2,
      eyebrow: 'Revisiones trazables',
      title: 'Cada avance, cada cambio, en su contexto.',
      description:
        'Registra avances y dificultades, acuerda ajustes y conserva el historial de decisiones con autoría y motivo.',
      ctaLabel: 'Explorar demo',
      ctaLink: '/dashboard',
      background: '/banner3.jpg',
    },
  ]);

  protected readonly highlights = signal<Highlight[]>([
    {
      id: 1,
      eyebrow: 'Contexto',
      title: 'Información que importa',
      description:
        'Objetivos, preferencias y disponibilidad declaradas por la persona asesorada. Sin inferencias clínicas.',
      image: '/home1.jpg',
    },
    {
      id: 2,
      eyebrow: 'Coordinación',
      title: 'Una sola conversación',
      description:
        'Entrenamiento y nutrición sobre la misma información, con autoría y responsabilidades claras.',
      image: '/home2.png',
    },
    {
      id: 3,
      eyebrow: 'Trazabilidad',
      title: 'Historial de decisiones',
      description:
        'Cada ajuste queda registrado con motivo, autor y fecha para acompañar la evolución.',
      image: '/home3.png',
    },
  ]);

  protected readonly currentSlide = signal(0);
  protected readonly autoPlayPaused = signal(false);
  private autoPlayInterval?: ReturnType<typeof setInterval>;

  constructor() {
    this.startAutoPlay();
    this.destroyRef.onDestroy(() => this.stopAutoPlay());
  }

  /** Returns a sanitized SafeStyle for background-image */
  safeUrl(url: string): SafeStyle {
    return this.sanitizer.bypassSecurityTrustStyle(`url('${url}')`);
  }

  private touchStartX = 0;
  private touchEndX = 0;

  onTouchStart(event: TouchEvent): void {
    this.touchStartX = event.changedTouches[0].clientX;
  }

  onTouchEnd(event: TouchEvent): void {
    this.touchEndX = event.changedTouches[0].clientX;
    const swipeDistance = this.touchStartX - this.touchEndX;
    if (Math.abs(swipeDistance) > 40) {
      if (swipeDistance > 0) {
        this.nextSlide();
      } else {
        this.prevSlide();
      }
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') this.prevSlide();
    if (event.key === 'ArrowRight') this.nextSlide();
  }

  prevSlide(): void {
    const total = this.slides().length;
    this.currentSlide.update(i => (i - 1 + total) % total);
    this.restartAutoPlay();
  }

  nextSlide(): void {
    const total = this.slides().length;
    this.currentSlide.update(i => (i + 1) % total);
    this.restartAutoPlay();
  }

  goToSlide(index: number): void {
    this.currentSlide.set(index);
    this.restartAutoPlay();
  }

  pauseAutoPlay(): void {
    this.autoPlayPaused.set(true);
    this.stopAutoPlay();
  }

  resumeAutoPlay(): void {
    this.autoPlayPaused.set(false);
    this.startAutoPlay();
  }

  private startAutoPlay(): void {
    if (this.autoPlayInterval) return;
    this.autoPlayInterval = setInterval(() => {
      const total = this.slides().length;
      this.currentSlide.update(i => (i + 1) % total);
    }, 7000);
  }

  private stopAutoPlay(): void {
    if (this.autoPlayInterval) {
      clearInterval(this.autoPlayInterval);
      this.autoPlayInterval = undefined;
    }
  }

  private restartAutoPlay(): void {
    this.stopAutoPlay();
    if (!this.autoPlayPaused()) this.startAutoPlay();
  }
}