import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard';
import { appConfig } from '../../app.config';
import { API_BASE } from '../../core/services/auth';
import { CoordinationService, MvpState } from '../../core/services/coordination.service';

const MOCK_DB_STATE: MvpState = {
  clientName: 'Laura Martínez',
  trainerName: 'Marcos Vargas',
  nutritionistName: 'Raquel Gómez',
  teamStatus: 'proposed',
  planStatus: 'active',
  weeklyTargetDays: 3,
  sessions: [
    { id: 'w1', day: 'Lunes', title: 'Fuerza Funcional', duration: '45 min', type: 'Fuerza', status: 'completed' },
  ],
  nutrition: [],
  checkIns: [],
  proposals: [],
  auditLog: [],
};

describe('DashboardComponent (Multiprofile MVP Flow & RBAC)', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let coordSvc: CoordinationService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    httpMock?.verify();
  });

  it('should hide role switcher for regular client and render client consensus actions', async () => {
    const payload = btoa(JSON.stringify({ sub: 'demo-client-01', email: 'laura@acrosfit.es', role: 'client', name: 'Laura Martínez' }));
    localStorage.setItem('acros-fit-token', `h.${payload}.s`);
    localStorage.setItem('acros-fit-user', JSON.stringify({ id: 'demo-client-01', email: 'laura@acrosfit.es', role: 'client', name: 'Laura Martínez' }));

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [...appConfig.providers, provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    const req = httpMock.expectOne(`${API_BASE}/mvp/state`);
    req.flush(structuredClone(MOCK_DB_STATE));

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

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [...appConfig.providers, provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    coordSvc = TestBed.inject(CoordinationService);
    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne(`${API_BASE}/mvp/state`).flush(structuredClone(MOCK_DB_STATE));
    httpMock.expectOne(`${API_BASE}/mvp/admin/users`).flush([]);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.isMasterAdmin()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('.role-switcher-bar')).not.toBeNull();

    component.switchRole('trainer');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Proponer ajuste de actividad física');

    coordSvc.createProposal('trainer', 'Rodaje suave 30 min', 'Fatiga laboral');
    const propReq = httpMock.expectOne(`${API_BASE}/mvp/proposals`);
    expect(propReq.request.method).toBe('POST');
    propReq.flush({
      ...structuredClone(MOCK_DB_STATE),
      planStatus: 'pending_approval',
      proposals: [
        {
          id: 'prop-1',
          author: 'Marcos Vargas',
          authorRole: 'trainer',
          domain: 'Actividad Física',
          targetSummary: 'Rodaje suave 30 min',
          reason: 'Fatiga laboral',
          status: 'pending',
          createdAt: 'Ahora mismo',
        },
      ],
    });

    component.switchRole('nutritionist');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Proponer ajuste nutricional coordinado');

    component.switchRole('client');
    fixture.detectChanges();
    const pending = coordSvc.pendingProposals()[0];
    expect(pending.id).toBe('prop-1');

    component.approveProposal(pending.id);
    const decideReq = httpMock.expectOne(`${API_BASE}/mvp/proposals/prop-1/decide`);
    expect(decideReq.request.method).toBe('POST');
    decideReq.flush({ ...structuredClone(MOCK_DB_STATE), proposals: [] });
    expect(coordSvc.pendingProposals().length).toBe(0);
  });
});
