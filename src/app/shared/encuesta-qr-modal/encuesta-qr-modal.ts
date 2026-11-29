import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import * as QRCode from 'qrcode';

export type TipoServicioEncuesta = 'visita_guiada' | 'taller' | 'combinado';

@Component({
  selector: 'app-encuesta-qr-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="qr-backdrop" (click)="cerrar.emit()">
      <div class="qr-card" (click)="$event.stopPropagation()">
        <div class="qr-header">
          <div>
            <small>Folio: {{ folio() || 'General' }}</small>
            <h3><i class="bi bi-qr-code me-2"></i>QR Encuesta de Satisfacción</h3>
          </div>
          <button type="button" class="qr-close" (click)="cerrar.emit()" aria-label="Cerrar">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <div class="qr-body">
          <div class="qr-config-row">
            <div class="qr-field">
              <label for="qrInstructor">Instructor / Guía (para el reporte SIGI):</label>
              <input
                id="qrInstructor"
                type="text"
                placeholder="Ej. Dr. Carlos Alberto Ruiz Jiménez"
                [ngModel]="instructor()"
                (ngModelChange)="instructor.set($event)"
              />
            </div>

            @if (tipoServicio() === 'taller' || tipoServicio() === 'combinado') {
            <div class="qr-field">
              <label for="qrTaller">Nombre del taller (opcional):</label>
              <input
                id="qrTaller"
                type="text"
                placeholder="Ej. Crea tu herbario"
                [ngModel]="nombreTaller()"
                (ngModelChange)="nombreTaller.set($event)"
              />
            </div>
            }
          </div>

          <div class="qr-preview-box">
            @if (qrDataUrl()) {
              <img [src]="qrDataUrl()" alt="Código QR de la encuesta de satisfacción" class="qr-image" />
            } @else {
              <div class="qr-loading">Generando código QR...</div>
            }
            <p class="qr-hint">
              Muestra este código al profesor responsable y visitantes al concluir el recorrido para que evalúen el servicio.
            </p>
            <code class="qr-url">{{ encuestaUrl() }}</code>
          </div>

          <div class="qr-actions">
            <button type="button" class="btn-qr btn-qr-outline" (click)="copiarEnlace()">
              <i class="bi" [class.bi-check2]="copiado()" [class.bi-clipboard]="!copiado()"></i>
              {{ copiado() ? 'Enlace copiado' : 'Copiar enlace' }}
            </button>
            <button type="button" class="btn-qr btn-qr-primary" (click)="descargarPng()" [disabled]="!qrDataUrl()">
              <i class="bi bi-download"></i>
              Descargar QR (PNG)
            </button>
          </div>

          <div class="qr-mail-box">
            <label for="qrCorreoProfesor"><i class="bi bi-envelope-fill me-1"></i> Enviar enlace por correo al profesor:</label>
            <div class="qr-mail-row">
              <input
                id="qrCorreoProfesor"
                type="email"
                placeholder="profesor@escuela.edu.mx"
                [ngModel]="correoDestino()"
                (ngModelChange)="correoDestino.set($event)"
              />
              <button type="button" class="btn-qr btn-qr-primary" [disabled]="enviandoCorreo()" (click)="enviarEnlacePorCorreo()">
                <i class="bi bi-send-fill"></i>
                {{ enviandoCorreo() ? 'Enviando...' : 'Enviar' }}
              </button>
            </div>
            @if (estadoCorreo()) {
              <small class="qr-feedback-ok">{{ estadoCorreo() }}</small>
            }
            @if (errorCorreo()) {
              <small class="qr-feedback-err">{{ errorCorreo() }}</small>
            }
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .qr-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1250;
      background: rgba(11, 34, 25, 0.72);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }
    .qr-card {
      width: 100%;
      max-width: 520px;
      max-height: 92vh;
      overflow-y: auto;
      background: #ffffff;
      border-radius: 14px;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.35);
    }
    .qr-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.35rem;
      background: linear-gradient(135deg, #183524 0%, #2e7d32 100%);
      color: #ffffff;
      border-bottom: 3px solid #f4b63f;
    }
    .qr-header small {
      color: #ffe082;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 0.75rem;
    }
    .qr-header h3 {
      margin: 0.15rem 0 0;
      font-size: 1.15rem;
      color: #ffffff;
    }
    .qr-close {
      width: 34px;
      height: 34px;
      border: none;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
      cursor: pointer;
    }
    .qr-close:hover { background: #dc3545; }
    .qr-body {
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .qr-config-row {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }
    .qr-field label {
      display: block;
      font-size: 0.82rem;
      font-weight: 700;
      color: #183524;
      margin-bottom: 0.25rem;
    }
    .qr-field input,
    .qr-mail-row input {
      width: 100%;
      padding: 0.55rem 0.75rem;
      border: 1.5px solid #cbd5ce;
      border-radius: 8px;
      font-size: 0.9rem;
      box-sizing: border-box;
    }
    .qr-preview-box {
      text-align: center;
      padding: 1rem;
      border: 1.5px dashed #a5d6a7;
      border-radius: 12px;
      background: #f6fbf7;
    }
    .qr-image {
      width: 240px;
      height: 240px;
      border-radius: 8px;
      background: #ffffff;
      padding: 8px;
      box-shadow: 0 4px 12px rgba(24, 53, 36, 0.12);
    }
    .qr-hint {
      margin: 0.75rem 0 0.4rem;
      font-size: 0.84rem;
      color: #354a3f;
    }
    .qr-url {
      display: block;
      font-size: 0.74rem;
      color: #183524;
      background: #e8f5e9;
      padding: 0.35rem 0.5rem;
      border-radius: 6px;
      word-break: break-all;
    }
    .qr-actions {
      display: flex;
      gap: 0.65rem;
      justify-content: center;
      flex-wrap: wrap;
    }
    .btn-qr {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.55rem 1rem;
      border-radius: 8px;
      font-size: 0.86rem;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-qr-primary {
      border: none;
      background: #2e7d32;
      color: #ffffff;
    }
    .btn-qr-primary:hover:not(:disabled) { background: #183524; }
    .btn-qr-primary:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-qr-outline {
      border: 1.5px solid #2e7d32;
      background: #ffffff;
      color: #183524;
    }
    .btn-qr-outline:hover { background: #e8f5e9; }
    .qr-mail-box {
      padding-top: 0.85rem;
      border-top: 1px solid #dce8de;
    }
    .qr-mail-box label {
      display: block;
      font-size: 0.83rem;
      font-weight: 700;
      color: #183524;
      margin-bottom: 0.35rem;
    }
    .qr-mail-row {
      display: flex;
      gap: 0.5rem;
    }
    .qr-feedback-ok {
      display: block;
      margin-top: 0.4rem;
      color: #1e8445;
      font-weight: 700;
    }
    .qr-feedback-err {
      display: block;
      margin-top: 0.4rem;
      color: #dc3545;
      font-weight: 700;
    }
  `]
})
export class EncuestaQrModalComponent {
  private http = inject(HttpClient);

  readonly folio = input<string>('');
  readonly tipoServicio = input<TipoServicioEncuesta>('visita_guiada');
  readonly instructorInicial = input<string>('');
  readonly cerrar = output<void>();

  readonly instructor = signal(localStorage.getItem('usuarioNombre') || '');
  readonly nombreTaller = signal('');
  readonly qrDataUrl = signal('');
  readonly copiado = signal(false);
  readonly correoDestino = signal('');
  readonly enviandoCorreo = signal(false);
  readonly estadoCorreo = signal('');
  readonly errorCorreo = signal('');

  readonly encuestaUrl = computed(() => {
    const params = new URLSearchParams();
    if (this.folio().trim()) params.set('folio', this.folio().trim());
    params.set('tipo', this.tipoServicio());
    if (this.instructor().trim()) params.set('instructor', this.instructor().trim());
    if (this.nombreTaller().trim()) params.set('taller', this.nombreTaller().trim());
    return `${window.location.origin}/encuesta-satisfaccion?${params.toString()}`;
  });

  constructor() {
    effect(() => {
      const inicial = this.instructorInicial().trim();
      if (inicial) this.instructor.set(inicial);
    });

    effect(() => {
      const url = this.encuestaUrl();
      void QRCode.toDataURL(url, {
        width: 320,
        margin: 2,
        color: { dark: '#183524', light: '#ffffff' }
      }).then(dataUrl => this.qrDataUrl.set(dataUrl));
    });
  }

  async copiarEnlace(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.encuestaUrl());
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2500);
    } catch {
      alert(this.encuestaUrl());
    }
  }

  descargarPng(): void {
    const url = this.qrDataUrl();
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `QR_Encuesta_${this.folio() || 'JBUAP'}.png`;
    link.click();
  }

  enviarEnlacePorCorreo(): void {
    const destino = this.correoDestino().trim();
    if (!destino || !destino.includes('@')) {
      this.errorCorreo.set('Ingresa un correo electrónico válido.');
      return;
    }

    const formData = new FormData();
    formData.append('destinatarios', JSON.stringify([destino]));
    formData.append('asunto', `Encuesta de Satisfacción - Jardín Botánico BUAP (${this.folio() || 'Visita'})`);
    formData.append(
      'mensaje',
      `Estimado(a) profesor(a),\n\nAgradecemos mucho su visita al Jardín Botánico Universitario BUAP.\n` +
      `Para continuar mejorando nuestros servicios educativos, le invitamos a compartir este enlace de encuesta de satisfacción con su grupo:\n\n` +
      `${this.encuestaUrl()}\n\n¡Muchas gracias por su participación!`
    );
    formData.append('folio', this.folio());
    formData.append('paso_id', 'envio-qr-encuesta');

    this.enviandoCorreo.set(true);
    this.estadoCorreo.set('');
    this.errorCorreo.set('');

    this.http.post<{ mensaje: string }>('/api/checklists/enviar-correo', formData).subscribe({
      next: () => {
        this.enviandoCorreo.set(false);
        this.estadoCorreo.set(`Enlace enviado correctamente a ${destino}.`);
        this.correoDestino.set('');
      },
      error: (err) => {
        this.enviandoCorreo.set(false);
        this.errorCorreo.set(err?.error?.detail || 'No se pudo enviar el correo.');
      }
    });
  }
}