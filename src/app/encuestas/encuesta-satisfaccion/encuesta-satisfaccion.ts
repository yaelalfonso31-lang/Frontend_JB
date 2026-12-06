import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgOptimizedImage } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';

@Component({
  selector: 'app-encuesta-satisfaccion',
  standalone: true,
  imports: [ReactiveFormsModule, NgOptimizedImage],
  templateUrl: './encuesta-satisfaccion.html',
  styleUrl: './encuesta-satisfaccion.scss'
})
export class EncuestaSatisfaccionComponent implements OnInit {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly folioAsociado = signal<string>('');
  readonly instructorAsociado = signal<string>('');
  readonly enviando = signal<boolean>(false);
  readonly encuestaEnviada = signal<boolean>(false);

  encuestaForm = this.fb.group({
    tipoServicio: ['visita_guiada', Validators.required],
    nombreTaller: [''],
    conociaJardin: ['', Validators.required],
    gustoVisita: ['', Validators.required],
    porqueNoGusto: [''],
    comoContacto: ['', Validators.required],
    atencionRecibida: [null as number | null, Validators.required],
    calidadInformacionVisita: [null as number | null],
    calidadInformacionTaller: [null as number | null],
    cumplioObjetivoVisita: [null as number | null],
    cumplioObjetivoTaller: [null as number | null],
    materialesAdecuadosVisita: [null as number | null],
    materialesAdecuadosTaller: [null as number | null],
    instalacionesAdecuadasVisita: [null as number | null],
    instalacionesAdecuadasTaller: [null as number | null],
    explicacionClaraVisita: [null as number | null],
    explicacionClaraTaller: [null as number | null],
    resolvioDudasVisita: [null as number | null],
    resolvioDudasTaller: [null as number | null],
    captoAtencionVisita: [null as number | null],
    captoAtencionTaller: [null as number | null],
    calificacionGeneral: [null as number | null, Validators.required],
    calificacionTaller: [null as number | null],
    cumplioExpectativas: ['', Validators.required],
    porqueNoExpectativas: [''],
    estadoSanitarios: [null as number | string | null],
    estadoExteriores: [null as number | string | null],
    estadoSalones: [null as number | string | null],
    pidioPropina: ['', Validators.required],
    comentarios: [''],
  });

  readonly opcionesAtencion = [
    { valor: 1, img: '/assets/caritas/mala.png', label: 'Mala' },
    { valor: 2, img: '/assets/caritas/regular.png', label: 'Regular' },
    { valor: 3, img: '/assets/caritas/buena.png', label: 'Buena' }
  ];

  get tipoServicioSeleccionado(): string {
    return this.encuestaForm.get('tipoServicio')?.value || 'visita_guiada';
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const folio = (params.get('folio') || '').trim();
    const tipo = (params.get('tipo') || '').trim();
    const instructor = (params.get('instructor') || '').trim();
    const taller = (params.get('taller') || '').trim();

    if (folio) this.folioAsociado.set(folio);
    if (instructor) this.instructorAsociado.set(instructor);

    if (tipo === 'visita_guiada' || tipo === 'taller' || tipo === 'combinado') {
      this.encuestaForm.controls.tipoServicio.setValue(tipo);
    }
    if (taller) {
      this.encuestaForm.controls.nombreTaller.setValue(taller);
    }

    this.actualizarValidacionesServicio(this.tipoServicioSeleccionado);
    this.encuestaForm.controls.tipoServicio.valueChanges.subscribe((nuevoTipo) => {
      this.actualizarValidacionesServicio(nuevoTipo || 'visita_guiada');
    });
  }

  private actualizarValidacionesServicio(tipo: string): void {
    const nombreTallerCtrl = this.encuestaForm.controls.nombreTaller;
    const califVisitaCtrl = this.encuestaForm.controls.calificacionGeneral;
    const califTallerCtrl = this.encuestaForm.controls.calificacionTaller;

    if (tipo === 'taller' || tipo === 'combinado') {
      nombreTallerCtrl.setValidators([Validators.required]);
      califTallerCtrl.setValidators([Validators.required]);
    } else {
      nombreTallerCtrl.clearValidators();
      califTallerCtrl.clearValidators();
      califTallerCtrl.setValue(null, { emitEvent: false });
    }

    if (tipo === 'visita_guiada' || tipo === 'combinado') {
      califVisitaCtrl.setValidators([Validators.required]);
    } else {
      califVisitaCtrl.clearValidators();
      califVisitaCtrl.setValue(null, { emitEvent: false });
    }

    nombreTallerCtrl.updateValueAndValidity({ emitEvent: false });
    califVisitaCtrl.updateValueAndValidity({ emitEvent: false });
    califTallerCtrl.updateValueAndValidity({ emitEvent: false });
  }

  enviarEncuesta(): void {
    if (this.enviando()) return;

    if (this.encuestaForm.invalid) {
      this.encuestaForm.markAllAsTouched();
      alert('Por favor responde las preguntas obligatorias antes de enviar.');
      return;
    }

    this.enviando.set(true);
    const formValues = this.encuestaForm.getRawValue();

    const payload = {
      folio: this.folioAsociado() || null,
      instructor: this.instructorAsociado() || '',
      tipo_servicio: formValues.tipoServicio,
      nombre_taller: formValues.nombreTaller || null,
      conocia_jardin: formValues.conociaJardin,
      gusto_visita: formValues.gustoVisita,
      porque_no_gusto: formValues.porqueNoGusto || null,
      como_contacto: formValues.comoContacto,
      atencion_recibida: formValues.atencionRecibida,
      calificacion_general: formValues.calificacionGeneral ?? formValues.calificacionTaller,
      cumplio_expectativas: formValues.cumplioExpectativas,
      porque_no_expectativas: formValues.porqueNoExpectativas || null,
      pidio_propina: formValues.pidioPropina,
      comentarios: formValues.comentarios || null,
      respuestas_detalle: {
        ...formValues,
        folio: this.folioAsociado() || null,
        instructor: this.instructorAsociado() || ''
      }
    };

    this.http.post('/api/encuestas', payload).subscribe({
      next: () => {
        this.enviando.set(false);
        this.encuestaEnviada.set(true);
      },
      error: (err) => {
        this.enviando.set(false);
        console.error('Error al guardar encuesta:', err);
        alert(err?.error?.detail || 'No se pudo enviar la encuesta. Por favor intenta de nuevo.');
      }
    });
  }

  irAlInicio(): void {
    this.router.navigate(['/inicio']);
  }
}