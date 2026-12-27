import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard';
import { appConfig } from '../../app.config';
import { CoordinationService } from '../../core/services/coordination.service';
import { AuthService } from '../../core/services/auth';

describe('DashboardComponent (Multiprofile MVP Flow & RBAC)', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let coordSvc: CoordinationService;
  let authSvc: AuthService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        ...appConfig.providers,
        provideHttpClient(),
        provideRouter([]),
      ],
    }).compileComponents();

    coordSvc = TestBed.inject(CoordinationService);
    authSvc = TestBed.inject(AuthService);
    coordSvc.resetDemo();
  });

  it('should hide role switcher for regular client and render client consensus actions', async () => {
    const payload = btoa(JSON.stringify({ sub: 'demo-client-01', email: 'laura@acrosfit.es', role: 'client', name: 'Laura Martínez' }));
    localStorage.setItem('acros-fit-token', `h.${payload}.s`);
    localStorage.setItem('acros-fit-user', JSON.stringify({ id: 'demo-client-01', email: 'laura@acrosfit.es', role: 'client', name: 'Laura Martínez' }));
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [...appConfig.providers, provideHttpClient(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(component.isMasterAdmin()).toBe(false);
    expect(el.querySelector('.role-switcher-bar')).toBeNull();
    expect(el.textContent).toContain('Confirmar equipo asignado');
  });

  it('should allow master admin to switch across client, trainer and nutritionist roles', async () => {
    const payload = btoa(JSON.stringify({ sub: 'usr-master-01', email: 'tacosta@uoc.edu', role: 'admin', name: 'Tomás Acosta' }));
    localStorage.setItem('acros-fit-token', `h.${payload}.s`);
    localStorage.setItem('acros-fit-user', JSON.stringify({ id: 'usr-master-01', email: 'tacosta@uoc.edu', role: 'admin', name: 'Tomás Acosta' }));
    // Re-create AuthService / TestBed with admin session
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [...appConfig.providers, provideHttpClient(), provideRouter([])],
    }).compileComponents();

    coordSvc = TestBed.inject(CoordinationService);
    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.isMasterAdmin()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.role-switcher-bar')).not.toBeNull();

    component.switchRole('trainer');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Proponer ajuste de actividad física');

    coordSvc.createProposal('trainer', 'Rodaje suave 30 min', 'Fatiga laboral');
    component.switchRole('nutritionist');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Proponer ajuste nutricional coordinado');

    component.switchRole('client');
    fixture.detectChanges();
    const pending = coordSvc.pendingProposals()[0];
    component.approveProposal(pending.id);
    expect(coordSvc.pendingProposals().length).toBe(1);
  });
});
