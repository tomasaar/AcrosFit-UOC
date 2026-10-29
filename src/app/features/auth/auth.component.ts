import {
  Component,
  inject,
  signal,
  computed,
  OnInit,
} from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
  AbstractControl,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/services/auth';
import { LoginRequest, RegisterRequest, UserRole } from '../../core/models/user.model';

type AuthTab = 'login' | 'register';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, LucideAngularModule],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.scss',
})
export class AuthComponent implements OnInit {
  private readonly fb     = inject(FormBuilder);
  private readonly auth   = inject(AuthService);
  private readonly route  = inject(ActivatedRoute);
  private readonly router = inject(Router);

  // ── Tabs ─────────────────────────────────────────────────────────────────────
  protected readonly activeTab   = signal<AuthTab>('login');
  protected readonly isLogin     = computed(() => this.activeTab() === 'login');
  protected readonly isRegister  = computed(() => this.activeTab() === 'register');

  // ── Estado de UI ─────────────────────────────────────────────────────────────
  protected readonly isLoading    = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  ngOnInit(): void {
    const url = this.router.url;
    const tabParam = this.route.snapshot.queryParams['tab'];
    if (url.includes('register') || tabParam === 'register') {
      this.activeTab.set('register');
    } else if (url.includes('login') || tabParam === 'login') {
      this.activeTab.set('login');
    }
  }

  // ── Formularios ───────────────────────────────────────────────────────────────
  protected readonly loginForm: FormGroup = this.fb.group({
    email:    ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly registerForm: FormGroup = this.fb.group({
    name:     ['', [Validators.required, Validators.minLength(2)]],
    email:    ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    role:     ['client', Validators.required],
  });

  // ── Roles disponibles ─────────────────────────────────────────────────────────
  protected readonly roles: { value: UserRole; label: string; description: string }[] = [
    {
      value: 'client',
      label: 'Persona asesorada',
      description: 'Recibe acompañamiento de entrenador y nutricionista',
    },
    {
      value: 'trainer',
      label: 'Entrenador/a',
      description: 'Acompaña el componente de actividad física',
    },
    {
      value: 'nutritionist',
      label: 'Profesional de nutrición',
      description: 'Prepara y revisa pautas nutricionales',
    },
  ];

  // ── Acciones ──────────────────────────────────────────────────────────────────

  switchTab(tab: AuthTab): void {
    this.activeTab.set(tab);
    this.errorMessage.set(null);
    this.loginForm.reset();
    this.registerForm.reset({ role: 'client' });
  }

  togglePassword(): void {
    this.showPassword.update(v => !v);
  }

  loginDemo(role: UserRole): void {
    this.auth.setDemoSession(role);
  }

  onLogin(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const req: LoginRequest = this.loginForm.getRawValue();
    this.auth.login(req).subscribe({
      error: (err) => {
        this.isLoading.set(false);
        // Si el backend no está disponible todavía en modo prototipo, permitir acceso como demo
        if (err?.status === 0 || !err?.status) {
          this.auth.setDemoSession('client', req.email.split('@')[0], req.email);
        } else {
          this.errorMessage.set(this.getErrorMessage(err));
        }
      },
      complete: () => this.isLoading.set(false),
    });
  }

  onRegister(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const req: RegisterRequest = this.registerForm.getRawValue();
    this.auth.register(req).subscribe({
      error: (err) => {
        this.isLoading.set(false);
        // Si el backend no está disponible todavía en modo prototipo, permitir acceso como demo con el rol elegido
        if (err?.status === 0 || !err?.status) {
          this.auth.setDemoSession(req.role, req.name, req.email);
        } else {
          this.errorMessage.set(this.getErrorMessage(err));
        }
      },
      complete: () => this.isLoading.set(false),
    });
  }

  // ── Helpers de validación ─────────────────────────────────────────────────────

  hasError(form: FormGroup, field: string, error: string): boolean {
    const ctrl: AbstractControl | null = form.get(field);
    return !!(ctrl && ctrl.touched && ctrl.hasError(error));
  }

  private getErrorMessage(err: any): string {
    const status = err?.status;
    if (status === 401 || status === 403)
      return 'Credenciales incorrectas. Verifica tu email y contraseña.';
    if (status === 409)
      return 'Ya existe una cuenta con ese email. Prueba a iniciar sesión.';
    if (status === 0)
      return 'No se puede conectar con el servidor. Inténtalo más tarde.';
    return 'Ha ocurrido un error inesperado. Inténtalo de nuevo.';
  }
}
