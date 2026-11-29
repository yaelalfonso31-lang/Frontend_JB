import { Component, ChangeDetectionStrategy, inject, OnInit, ViewChild, ElementRef, AfterViewInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-evaluacion-servicios-interno',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './evaluacion-servicios.html',
  styleUrl: './evaluacion-servicios.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvaluacionServiciosComponent implements OnInit, AfterViewInit {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);

  @ViewChild('signatureCanvas') signatureCanvas!: ElementRef<HTMLCanvasElement>;
  private ctx!: CanvasRenderingContext2D;
  private isDrawing = false;
  private signatureDataUrl: string | null = null;

  readonly guardando = signal(false);
  readonly buscando = signal(false);
  readonly mensajeExito = signal('');
  readonly mensajeError = signal('');

  readonly form = this.fb.nonNullable.group({
    tipoServicio: ['visita_guiada', Validators.required],
    folio: ['', Validators.required],
    fecha: ['', Validators.required],
    nombreEscuela: ['', Validators.required],
    instructorVisita: [''],
    instructorTaller: [''],

    fechaRevision: [''],
    instructorRevision: [''],
    observaciones: [''],

    estudiantesReservados: [0, [Validators.min(0)]],
    maestrosReservados: [0, [Validators.min(0)]],
    padresReservados: [0, [Validators.min(0)]],

    estudiantesRecibidos: [0, [Validators.min(0)]],
    maestrosRecibidos: [0, [Validators.min(0)]],
    padresRecibidos: [0, [Validators.min(0)]],

    horaInicio: [''],
    adelantoInicio: [0, [Validators.min(0)]],
    retrasoInicio: [0, [Validators.min(0)]],
    causaInicio: [''],
    horaTermino: [''],
    retrasoTermino: [0, [Validators.min(0)]],
    causaTermino: [''],
  });

  get tipoServicioSeleccionado(): string {
    return this.form.controls.tipoServicio.value;
  }

  ngOnInit(): void {
    const hoy = new Date().toISOString().split('T')[0];
    const usuarioActual = localStorage.getItem('usuarioNombre') || '';
    const folioParam = (this.route.snapshot.queryParamMap.get('folio') || '').trim();

    this.form.patchValue({
      fecha: hoy,
      fechaRevision: hoy,
      instructorVisita: usuarioActual,
      instructorRevision: usuarioActual,
      folio: folioParam
    });

    if (folioParam) {
      this.buscarPorFolio(true);
    }
  }

  ngAfterViewInit(): void {
    const canvas = this.signatureCanvas.nativeElement;
    canvas.width = canvas.parentElement?.clientWidth || 500;
    canvas.height = 160;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.lineWidth = 2;
    this.ctx.lineCap = 'round';
    this.ctx.strokeStyle = '#0f172a';

    if (this.signatureDataUrl) {
      this.dibujarFirmaEnCanvas(this.signatureDataUrl);
    }
  }

  startDrawing(event: MouseEvent): void {
    this.isDrawing = true;
    this.ctx.beginPath();
    this.ctx.moveTo(event.offsetX, event.offsetY);
  }

  draw(event: MouseEvent): void {
    if (!this.isDrawing) return;
    this.ctx.lineTo(event.offsetX, event.offsetY);
    this.ctx.stroke();
  }

  startDrawingTouch(event: TouchEvent): void {
    event.preventDefault();
    const rect = this.signatureCanvas.nativeElement.getBoundingClientRect();
    const touch = event.touches[0];
    this.isDrawing = true;
    this.ctx.beginPath();
    this.ctx.moveTo(touch.clientX - rect.left, touch.clientY - rect.top);
  }

  drawTouch(event: TouchEvent): void {
    event.preventDefault();
    if (!this.isDrawing) return;
    const rect = this.signatureCanvas.nativeElement.getBoundingClientRect();
    const touch = event.touches[0];
    this.ctx.lineTo(touch.clientX - rect.left, touch.clientY - rect.top);
    this.ctx.stroke();
  }

  stopDrawing(): void {
    if (this.isDrawing) {
      this.isDrawing = false;
      this.signatureDataUrl = this.signatureCanvas.nativeElement.toDataURL('image/png');
    }
  }

  clearSignature(): void {
    const canvas = this.signatureCanvas.nativeElement;
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.signatureDataUrl = null;
  }

  private dibujarFirmaEnCanvas(dataUrl: string): void {
    if (!this.ctx || !this.signatureCanvas) return;
    const img = new Image();
    img.onload = () => {
      const canvas = this.signatureCanvas.nativeElement;
      this.ctx.clearRect(0, 0, canvas.width, canvas.height);
      this.ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = dataUrl;
  }

  guardarEvaluacion(): void {
    if (this.guardando()) return;
    this.mensajeExito.set('');
    this.mensajeError.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.mensajeError.set('Completa los campos obligatorios (Folio, Fecha y Nombre de la Escuela).');
      return;
    }

    if (!this.signatureDataUrl) {
      this.mensajeError.set('Se requiere la firma electrónica del instructor para guardar la evaluación.');
      return;
    }

    const payload = {
      ...this.form.getRawValue(),
      firmaDigitalBase64: this.signatureDataUrl,
      timestampFirma: new Date().toISOString()
    };

    this.guardando.set(true);
    this.http.post('/api/evaluaciones-internas', payload).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mensajeExito.set(`Evaluación interna del folio ${payload.folio} guardada correctamente en MariaDB.`);
      },
      error: (err) => {
        this.guardando.set(false);
        this.mensajeError.set(err?.error?.detail || 'Error al registrar la evaluación en el servidor.');
      }
    });
  }

  buscarPorFolio(silencioso = false): void {
    const folio = this.form.controls.folio.value.trim();
    if (!folio) {
      if (!silencioso) this.mensajeError.set('Ingresa un número de folio para buscar.');
      return;
    }

    this.buscando.set(true);
    this.mensajeError.set('');
    this.mensajeExito.set('');

    this.http.get<any>(`/api/evaluaciones-internas/${encodeURIComponent(folio)}`).subscribe({
      next: (datosPrevios) => {
        this.buscando.set(false);
        this.form.patchValue(datosPrevios);
        if (datosPrevios.firmaDigitalBase64) {
          this.signatureDataUrl = datosPrevios.firmaDigitalBase64;
          this.dibujarFirmaEnCanvas(datosPrevios.firmaDigitalBase64);
        }
        if (!silencioso) {
          this.mensajeExito.set(`Datos cargados para el folio ${folio}.`);
        }
      },
      error: () => {
        this.buscando.set(false);
        if (!silencioso) {
          this.mensajeError.set('No se encontró un registro previo ni solicitud con ese folio. Puedes llenarlo como nuevo.');
        }
      }
    });
  }
}