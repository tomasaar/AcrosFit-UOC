import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { API_BASE, AuthService } from '../services/auth';

/**
 * AuthInterceptor — añade el token JWT como Bearer header
 * a todas las peticiones salientes hacia la API propia.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth  = inject(AuthService);
  const token = auth.getToken();

  if (token && req.url.startsWith(API_BASE)) {
    const authReq = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    });
    return next(authReq);
  }

  return next(req);
};
