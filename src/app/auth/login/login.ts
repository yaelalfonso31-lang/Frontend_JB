import { Component, ChangeDetectionStrategy, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { NgOptimizedImage } from '@angular/common';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, NgOptimizedImage],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private http = inject(HttpClient);

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]]
  });

  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);
  showPassword = signal<boolean>(false);

  ngOnInit(): void {
    const host = globalThis.location?.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
      this.router.navigate(['/administrador/dashboard']);
    }
  }

  togglePassword(): void {
    this.showPassword.update(v => !v);
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const credenciales = this.loginForm.getRawValue();

    this.http.post<any>('/api/login', credenciales).subscribe({
      next: (respuesta) => {
        this.isLoading.set(false);
        const rol = String(respuesta.usuario?.rol || '').toLowerCase();

        localStorage.setItem('usuarioRol', rol);
        localStorage.setItem('usuarioNombre', respuesta.usuario?.nombre || credenciales.email);
        localStorage.setItem('usuarioCorreo', respuesta.usuario?.correo || credenciales.email);
        localStorage.setItem('token', respuesta.token);

        if (rol === 'colaborador') {
          this.router.navigate(['/colaborador/dashboard']);
        } else if (rol === 'administrador' || rol === 'admin') {
          this.router.navigate(['/administrador/dashboard']);
        } else {
          this.errorMessage.set('Rol de usuario no reconocido. Contacta al administrador.');
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        if (err.status === 401) {
          this.errorMessage.set('Correo o contraseña incorrectos.');
        } else if (err.status === 403) {
          this.errorMessage.set(err?.error?.detail || 'Tu cuenta se encuentra inactiva.');
        } else {
          this.errorMessage.set('Ocurrió un error al conectar con el servidor.');
        }
      }
    });
  }

  irAlFormulario(): void {
    this.router.navigate(['/inicio']);
  }

  irARecuperarContra(): void {
    this.router.navigate(['/recuperar-contra']);
  }

  irARegistrarColaborador(): void {
    this.router.navigate(['/registro-colaborador']);
  }
}
