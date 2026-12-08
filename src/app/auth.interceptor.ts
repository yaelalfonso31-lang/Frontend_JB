import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const token = localStorage.getItem('token');

  const peticion = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(peticion).pipe(
    catchError((err: unknown) => {
      const esEntornoLocal = globalThis.location?.hostname === 'localhost' ||
        globalThis.location?.hostname === '127.0.0.1' ||
        globalThis.location?.hostname === '[::1]';

      if (
        !esEntornoLocal &&
        err instanceof HttpErrorResponse &&
        err.status === 401 &&
        !req.url.includes('/api/login')
      ) {
        localStorage.removeItem('token');
        localStorage.removeItem('usuarioRol');
        localStorage.removeItem('usuarioNombre');
        localStorage.removeItem('usuarioCorreo');
        router.navigate(['/login']);
      }
      return throwError(() => err);
    })
  );
};
