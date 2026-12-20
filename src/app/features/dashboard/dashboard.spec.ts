import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard';
import { appConfig } from '../../app.config';
import { CoordinationService } from '../../core/services/coordination.service';

describe('DashboardComponent (Multiprofile MVP Flow)', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let coordSvc: CoordinationService;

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
    coordSvc.resetDemo();
    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create and render client consensus actions', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(component).toBeTruthy();
    expect(el.textContent).toContain('Eje Multiprofesional');
    expect(el.textContent).toContain('Confirmar equipo asignado');
  });

  it('should support full E2E coordination cycle across client, trainer and nutritionist roles', () => {
    // 1. Client accepts proposed team
    component.confirmTeamAssignment();
    expect(coordSvc.state().teamStatus).toBe('active');

    // 2. Trainer proposes a workout adjustment
    component.switchRole('trainer');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Proponer ajuste de actividad física');

    coordSvc.createProposal('trainer', 'Sustituir series por rodaje suave 30 min', 'Fatiga laboral reportada');
    expect(coordSvc.pendingProposals().length).toBe(2);

    // 3. Nutritionist proposes a synchronized nutrition adjustment
    component.switchRole('nutritionist');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Proponer ajuste nutricional coordinado');

    coordSvc.createProposal('nutritionist', 'Cena ligera con caldo y tortilla francesa', 'Recuperación nocturna');
    expect(coordSvc.pendingProposals().length).toBe(3);

    // 4. Client approves proposal and submits check-in
    component.switchRole('client');
    const firstPending = coordSvc.pendingProposals()[0];
    component.approveProposal(firstPending.id);
    expect(coordSvc.pendingProposals().length).toBe(2);

    coordSvc.submitCheckIn({ energy: 5, sleep: 4, stress: 'low', barriers: 'Semana fluida' });
    expect(coordSvc.latestCheckIn()?.energy).toBe(5);
  });
});
