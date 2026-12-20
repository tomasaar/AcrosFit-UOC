import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from './auth';

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should be created unauthenticated by default', () => {
    expect(service).toBeTruthy();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.getToken()).toBeNull();
  });

  it('should authenticate and store token on login', () => {
    const payload = btoa(JSON.stringify({ sub: 'u1', email: 'laura@acrosfit.es', role: 'client', name: 'Laura' }));
    const fakeJwt = `header.${payload}.sig`;
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    service.login({ email: 'laura@acrosfit.es', password: 'Password123!' }).subscribe();

    const req = httpMock.expectOne('http://localhost:3001/api/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush({ access_token: fakeJwt });

    expect(service.isAuthenticated()).toBe(true);
    expect(service.user()?.email).toBe('laura@acrosfit.es');
    expect(service.role()).toBe('client');
    expect(localStorage.getItem('acros-fit-token')).toBe(fakeJwt);
    expect(navSpy).toHaveBeenCalledWith(['/dashboard']);
  });

  it('should clear session on logout', () => {
    localStorage.setItem('acros-fit-token', 'abc.def.ghi');
    localStorage.setItem('acros-fit-user', JSON.stringify({ id: '1', email: 'a@b.c', role: 'client' }));
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    service.logout();

    expect(service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('acros-fit-token')).toBeNull();
    expect(navSpy).toHaveBeenCalledWith(['/']);
  });
});
