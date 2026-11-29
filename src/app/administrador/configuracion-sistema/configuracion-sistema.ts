import { Component, ChangeDetectionStrategy, signal, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

interface DiaFestivo {
  id: number;
  fecha: string;
  nombre: string;
}

interface ContactoDirectorio {
  id: number;
  nombre: string;
  area: string;
  cargo: string;
  correo: string;
  activo: boolean;
}

@Component({
  selector: 'app-configuracion-sistema',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './configuracion-sistema.html',
  styleUrl: './configuracion-sistema.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ConfiguracionSistemaComponent implements OnInit {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);

  readonly fechaActual = new Date();
  limiteVisitantes = signal(100);
  diasFestivos = signal<DiaFestivo[]>([]);
  contactos = signal<ContactoDirectorio[]>([]);
  mostrarFormularioDia = signal(false);
  mostrarFormularioContacto = signal(false);
  contactoEditandoId = signal<number | null>(null);
  mensajeGuardado = signal('');
  errorMensaje = signal('');

  readonly areasDisponibles = [
    { valor: 'horticultura_limpieza', texto: 'Horticultura / Limpieza' },
    { valor: 'marketing', texto: 'Relaciones Públicas y Marketing' },
    { valor: 'contabilidad', texto: 'Área Contable / Pagos' },
    { valor: 'dasu', texto: 'DASU (Seguridad Universitaria)' },
    { valor: 'compras', texto: 'Compras / Materiales' },
    { valor: 'administrativa', texto: 'Secretaría Administrativa' },
    { valor: 'instructor', texto: 'Instructor / Profesor' },
    { valor: 'otro', texto: 'Otro' }
  ];

  configForm = this.fb.nonNullable.group({
    limiteVisitantes: [100, [Validators.required, Validators.min(1)]]
  });

  diaFestivoForm = this.fb.nonNullable.group({
    fecha: ['', Validators.required],
    nombre: ['', Validators.required]
  });

  contactoForm = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    area: ['instructor', Validators.required],
    cargo: [''],
    correo: ['', [Validators.required, Validators.email]]
  });

  ngOnInit(): void {
    this.cargarConfiguracion();
    this.cargarDirectorio();
  }

  cargarConfiguracion(): void {
    this.http.get<{ limiteVisitantes: number; diasFestivos: DiaFestivo[] }>('/api/configuracion')
      .subscribe({
        next: (data) => {
          this.limiteVisitantes.set(data.limiteVisitantes || 100);
          this.configForm.patchValue({ limiteVisitantes: data.limiteVisitantes || 100 });
          this.diasFestivos.set(data.diasFestivos || []);
        },
        error: () => {
          this.errorMensaje.set('No se pudo cargar la configuración desde el servidor.');
        }
      });
  }

  cargarDirectorio(): void {
    this.http.get<ContactoDirectorio[]>('/api/directorio').subscribe({
      next: (data) => this.contactos.set(data),
      error: () => this.errorMensaje.set('No se pudo cargar el directorio de correos.')
    });
  }

  guardarConfiguracion(): void {
    if (this.configForm.invalid) return;
    const valor = this.configForm.get('limiteVisitantes')?.value;
    if (valor === undefined || typeof valor !== 'number') return;

    this.errorMensaje.set('');
    this.http.put('/api/configuracion', { limiteVisitantes: valor }).subscribe({
      next: () => {
        this.limiteVisitantes.set(valor);
        this.mostrarToast('Límite de visitantes actualizado correctamente.');
      },
      error: (err) => {
        this.errorMensaje.set(err?.error?.detail || 'No se pudo actualizar la configuración.');
      }
    });
  }

  abrirFormularioDia(): void {
    this.mostrarFormularioDia.set(true);
  }

  cerrarFormularioDia(): void {
    this.mostrarFormularioDia.set(false);
    this.diaFestivoForm.reset();
  }

  agregarDiaFestivo(): void {
    if (this.diaFestivoForm.invalid) return;
    const payload = {
      fecha: this.diaFestivoForm.get('fecha')?.value || '',
      nombre: this.diaFestivoForm.get('nombre')?.value.trim() || ''
    };

    this.errorMensaje.set('');
    this.http.post<DiaFestivo>('/api/configuracion/dias-festivos', payload).subscribe({
      next: () => {
        this.cargarConfiguracion();
        this.cerrarFormularioDia();
        this.mostrarToast('Fecha bloqueada agregada exitosamente.');
      },
      error: (err) => {
        this.errorMensaje.set(err?.error?.detail || 'No se pudo agregar el día festivo.');
      }
    });
  }

  eliminarDiaFestivo(id: number): void {
    this.http.delete(`/api/configuracion/dias-festivos/${id}`).subscribe({
      next: () => {
        this.diasFestivos.update(dias => dias.filter(d => d.id !== id));
        this.mostrarToast('Fecha desbloqueada correctamente.');
      },
      error: () => this.errorMensaje.set('No se pudo eliminar la fecha bloqueada.')
    });
  }

  abrirFormularioContacto(contacto?: ContactoDirectorio): void {
    if (contacto) {
      this.contactoEditandoId.set(contacto.id);
      this.contactoForm.patchValue({
        nombre: contacto.nombre,
        area: contacto.area,
        cargo: contacto.cargo,
        correo: contacto.correo
      });
    } else {
      this.contactoEditandoId.set(null);
      this.contactoForm.reset({ nombre: '', area: 'instructor', cargo: '', correo: '' });
    }
    this.mostrarFormularioContacto.set(true);
  }

  cerrarFormularioContacto(): void {
    this.mostrarFormularioContacto.set(false);
    this.contactoEditandoId.set(null);
    this.contactoForm.reset({ nombre: '', area: 'instructor', cargo: '', correo: '' });
  }

  guardarContacto(): void {
    if (this.contactoForm.invalid) {
      this.contactoForm.markAllAsTouched();
      return;
    }

    const payload = { ...this.contactoForm.getRawValue(), activo: true };
    const id = this.contactoEditandoId();
    const peticion = id
      ? this.http.put(`/api/directorio/${id}`, payload)
      : this.http.post('/api/directorio', payload);

    this.errorMensaje.set('');
    peticion.subscribe({
      next: () => {
        this.cargarDirectorio();
        this.cerrarFormularioContacto();
        this.mostrarToast(id ? 'Contacto actualizado correctamente.' : 'Contacto agregado al directorio.');
      },
      error: (err) => this.errorMensaje.set(err?.error?.detail || 'No se pudo guardar el contacto.')
    });
  }

  eliminarContacto(id: number): void {
    if (!confirm('¿Eliminar este contacto del directorio?')) return;
    this.http.delete(`/api/directorio/${id}`).subscribe({
      next: () => {
        this.contactos.update(lista => lista.filter(c => c.id !== id));
        this.mostrarToast('Contacto eliminado del directorio.');
      },
      error: () => this.errorMensaje.set('No se pudo eliminar el contacto.')
    });
  }

  etiquetaArea(area: string): string {
    return this.areasDisponibles.find(a => a.valor === area)?.texto || area;
  }

  private mostrarToast(mensaje: string): void {
    this.mensajeGuardado.set(mensaje);
    setTimeout(() => this.mensajeGuardado.set(''), 3500);
  }
}