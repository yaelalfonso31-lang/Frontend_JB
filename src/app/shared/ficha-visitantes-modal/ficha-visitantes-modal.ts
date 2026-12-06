import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface SolicitudMonitorItem {
  folio?: string;
  solicitante?: string;
  escuela?: string;
  nivel?: string;
  fechaVisita?: string;
  horaVisita?: string;
  num_grupos?: number;
  estudiantes_grupo?: number;
  num_maestros?: number;
  num_padres?: number;
  numeroVisitantes?: number;
  colaboradorNombre?: string;
  totalAlumnos?: number;
}

interface FichaVisitantesState {
  fecha: string;
  horaReservada: string;
  horaLlegada: string;
  escuela: string;
  nivel: string;
  estudiantes: number;
  padres: number;
  docentes: number;
  guiaEducativo: string;
}

const STORAGE_PREFIX = 'jbuap-ficha-visitantes';

@Component({
  selector: 'app-ficha-visitantes-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ficha-backdrop" (click)="cerrar.emit()">
      <div class="ficha-card" (click)="$event.stopPropagation()">
        <div class="ficha-header">
          <div>
            <small>VIEP · Jardín Botánico Universitario BUAP · Folio: {{ folio() || 'S/F' }}</small>
            <h3><i class="bi bi-person-lines-fill me-2"></i>Ficha de Recepción de Visitantes</h3>
          </div>
          <button type="button" class="ficha-close" (click)="cerrar.emit()" aria-label="Cerrar">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <div class="ficha-body">
          @if (cargando()) {
            <div class="ficha-info">Cargando datos de la solicitud...</div>
          }

          <div class="ficha-grid-3">
            <div class="ficha-field">
              <label for="fichaFecha">Fecha</label>
              <input id="fichaFecha" type="date" [ngModel]="fecha()" (ngModelChange)="fecha.set($event); guardarBorrador()" />
            </div>
            <div class="ficha-field">
              <label for="fichaHoraRes">Hora reservada</label>
              <input id="fichaHoraRes" type="time" [ngModel]="horaReservada()" (ngModelChange)="horaReservada.set($event); guardarBorrador()" />
            </div>
            <div class="ficha-field">
              <label for="fichaHoraLleg">Hora de llegada</label>
              <input id="fichaHoraLleg" type="time" [ngModel]="horaLlegada()" (ngModelChange)="horaLlegada.set($event); guardarBorrador()" />
            </div>
          </div>

          <div class="ficha-grid-2">
            <div class="ficha-field">
              <label for="fichaEscuela">Escuela / Institución</label>
              <input id="fichaEscuela" type="text" placeholder="Nombre de la escuela"
                [ngModel]="escuela()" (ngModelChange)="escuela.set($event); guardarBorrador()" />
            </div>
            <div class="ficha-field">
              <label for="fichaNivel">Nivel escolar</label>
              <input id="fichaNivel" type="text" placeholder="Ej. Primaria, Secundaria, Licenciatura"
                [ngModel]="nivel()" (ngModelChange)="nivel.set($event); guardarBorrador()" />
            </div>
          </div>

          <div class="ficha-grid-3">
            <div class="ficha-field">
              <label for="fichaEst">Estudiantes recibidos</label>
              <input id="fichaEst" type="number" min="0"
                [ngModel]="estudiantes()" (ngModelChange)="estudiantes.set(aEntero($event)); guardarBorrador()" />
            </div>
            <div class="ficha-field">
              <label for="fichaPadres">Padres de familia</label>
              <input id="fichaPadres" type="number" min="0"
                [ngModel]="padres()" (ngModelChange)="padres.set(aEntero($event)); guardarBorrador()" />
            </div>
            <div class="ficha-field">
              <label for="fichaDocentes">Docentes (Cortesías)</label>
              <input id="fichaDocentes" type="number" min="0"
                [ngModel]="docentes()" (ngModelChange)="docentes.set(aEntero($event)); guardarBorrador()" />
            </div>
          </div>

          <div class="ficha-totales">
            <div class="total-box">
              <span>Total recibidos</span>
              <strong>{{ totalRecibidos() }}</strong>
            </div>
            <div class="total-box total-box--pay">
              <span>Total pagados (Est. + Padres)</span>
              <strong>{{ totalPagados() }}</strong>
            </div>
            <div class="total-box">
              <span>Cortesías (Docentes)</span>
              <strong>{{ docentes() }}</strong>
            </div>
          </div>

          <div class="ficha-field">
            <label for="fichaGuia">Guía educativo responsable</label>
            <input id="fichaGuia" type="text" placeholder="Nombre completo del guía"
              [ngModel]="guiaEducativo()" (ngModelChange)="guiaEducativo.set($event); guardarBorrador()" />
          </div>

          <p class="ficha-note">
            <i class="bi bi-info-circle-fill me-1"></i>
            El documento PDF incluye espacio para <strong>Firma</strong> y <strong>Sello del Área Administrativa</strong>.
          </p>
        </div>

        <div class="ficha-footer">
          <button type="button" class="btn-ficha btn-ficha-cancel" (click)="cerrar.emit()">Cerrar</button>
          <button type="button" class="btn-ficha btn-ficha-outline" (click)="imprimirFicha()">
            <i class="bi bi-printer-fill"></i> Imprimir
          </button>
          <button type="button" class="btn-ficha btn-ficha-primary" (click)="descargarPdf()">
            <i class="bi bi-file-earmark-pdf-fill"></i> Descargar Ficha PDF
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .ficha-backdrop {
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
    .ficha-card {
      width: 100%;
      max-width: 640px;
      max-height: 92vh;
      overflow-y: auto;
      background: #ffffff;
      border-radius: 14px;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.35);
      display: flex;
      flex-direction: column;
    }
    .ficha-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 1rem 1.35rem;
      background: linear-gradient(135deg, #183524 0%, #2e7d32 100%);
      color: #ffffff;
      border-bottom: 3px solid #f4b63f;
    }
    .ficha-header small {
      color: #ffe082;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 0.72rem;
    }
    .ficha-header h3 {
      margin: 0.15rem 0 0;
      font-size: 1.15rem;
      color: #ffffff;
    }
    .ficha-close {
      width: 34px;
      height: 34px;
      border: none;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
      cursor: pointer;
    }
    .ficha-close:hover { background: #dc3545; }
    .ficha-body {
      padding: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }
    .ficha-info {
      padding: 0.55rem 0.8rem;
      border-radius: 8px;
      background: #e8f5e9;
      color: #183524;
      font-size: 0.85rem;
      font-weight: 600;
    }
    .ficha-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.75rem;
    }
    .ficha-grid-2 {
      display: grid;
      grid-template-columns: 1.5fr 1fr;
      gap: 0.75rem;
    }
    @media (max-width: 600px) {
      .ficha-grid-3, .ficha-grid-2 { grid-template-columns: 1fr; }
    }
    .ficha-field label {
      display: block;
      font-size: 0.82rem;
      font-weight: 700;
      color: #183524;
      margin-bottom: 0.25rem;
    }
    .ficha-field input {
      width: 100%;
      padding: 0.55rem 0.75rem;
      border: 1.5px solid #cbd5ce;
      border-radius: 8px;
      font-size: 0.9rem;
      box-sizing: border-box;
    }
    .ficha-totales {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.75rem;
    }
    .total-box {
      text-align: center;
      padding: 0.7rem 0.5rem;
      border-radius: 10px;
      background: #f4f8f5;
      border: 1px solid #d5e3d7;
    }
    .total-box--pay {
      background: #e8f5e9;
      border-color: #81c784;
    }
    .total-box span {
      display: block;
      font-size: 0.75rem;
      color: #55665c;
      font-weight: 700;
    }
    .total-box strong {
      font-size: 1.35rem;
      color: #183524;
    }
    .ficha-note {
      margin: 0;
      font-size: 0.82rem;
      color: #55665c;
      background: #fff8e6;
      border-left: 3px solid #f4b63f;
      padding: 0.55rem 0.75rem;
      border-radius: 6px;
    }
    .ficha-footer {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 0.6rem;
      padding: 0.95rem 1.25rem;
      background: #f4f8f5;
      border-top: 1px solid #dce8de;
    }
    .btn-ficha {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.55rem 1rem;
      border-radius: 8px;
      font-size: 0.86rem;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-ficha-primary { border: none; background: #2e7d32; color: #ffffff; }
    .btn-ficha-primary:hover { background: #183524; }
    .btn-ficha-outline { border: 1.5px solid #2e7d32; background: #ffffff; color: #183524; }
    .btn-ficha-outline:hover { background: #e8f5e9; }
    .btn-ficha-cancel { border: 1px solid #cbd5ce; background: #ffffff; color: #495057; }
  `]
})
export class FichaVisitantesModalComponent {
  private http = inject(HttpClient);

  readonly folio = input<string>('');
  readonly guiaInicial = input<string>('');
  readonly cerrar = output<void>();

  readonly cargando = signal(false);
  readonly fecha = signal(new Date().toISOString().slice(0, 10));
  readonly horaReservada = signal('09:00');
  readonly horaLlegada = signal(this.horaActual());
  readonly escuela = signal('');
  readonly nivel = signal('');
  readonly estudiantes = signal(0);
  readonly padres = signal(0);
  readonly docentes = signal(0);
  readonly guiaEducativo = signal(localStorage.getItem('usuarioNombre') || '');

  readonly totalPagados = computed(() => Math.max(0, this.estudiantes()) + Math.max(0, this.padres()));
  readonly totalRecibidos = computed(() => this.totalPagados() + Math.max(0, this.docentes()));

  constructor() {
    effect(() => {
      const f = this.folio().trim();
      const guia = this.guiaInicial().trim();
      if (guia && !this.guiaEducativo()) {
        this.guiaEducativo.set(guia);
      }
      this.cargarDatos(f);
    });
  }

  aEntero(valor: unknown): number {
    const n = Number(valor);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  }

  guardarBorrador(): void {
    const f = this.folio().trim();
    if (!f) return;
    const estado: FichaVisitantesState = {
      fecha: this.fecha(),
      horaReservada: this.horaReservada(),
      horaLlegada: this.horaLlegada(),
      escuela: this.escuela(),
      nivel: this.nivel(),
      estudiantes: this.estudiantes(),
      padres: this.padres(),
      docentes: this.docentes(),
      guiaEducativo: this.guiaEducativo()
    };
    try {
      localStorage.setItem(`${STORAGE_PREFIX}:${encodeURIComponent(f)}`, JSON.stringify(estado));
    } catch {
      // Ignorar si el almacenamiento local no está disponible.
    }
  }

  descargarPdf(): void {
    const doc = this.construirPdfOficial();
    doc.save(`Ficha_Recepcion_Visitantes_${this.folio() || 'JBUAP'}.pdf`);
  }

  imprimirFicha(): void {
    const doc = this.construirPdfOficial();
    doc.autoPrint();
    window.open(doc.output('bloburl'), '_blank');
  }

  private cargarDatos(folio: string): void {
    if (!folio) return;

    try {
      const guardado = localStorage.getItem(`${STORAGE_PREFIX}:${encodeURIComponent(folio)}`);
      if (guardado) {
        const d = JSON.parse(guardado) as Partial<FichaVisitantesState>;
        this.fecha.set(d.fecha ?? this.fecha());
        this.horaReservada.set(d.horaReservada ?? '09:00');
        this.horaLlegada.set(d.horaLlegada ?? this.horaActual());
        this.escuela.set(d.escuela ?? '');
        this.nivel.set(d.nivel ?? '');
        this.estudiantes.set(this.aEntero(d.estudiantes));
        this.padres.set(this.aEntero(d.padres));
        this.docentes.set(this.aEntero(d.docentes));
        this.guiaEducativo.set(d.guiaEducativo ?? (this.guiaInicial() || localStorage.getItem('usuarioNombre') || ''));
        return;
      }
    } catch {
      // Continuar con carga desde servidor
    }

    this.cargando.set(true);
    this.http.get<SolicitudMonitorItem[]>('/api/monitor/solicitudes').subscribe({
      next: (lista) => {
        this.cargando.set(false);
        const sol = lista.find(item => item.folio === folio);
        if (!sol) return;

        const estReservados = sol.totalAlumnos
        ?? (sol.estudiantes_grupo !== undefined
          ? (sol.num_grupos ?? 1) * sol.estudiantes_grupo
          : (sol.numeroVisitantes ?? 0));

        this.fecha.set(sol.fechaVisita || this.fecha());
        this.horaReservada.set(sol.horaVisita || '09:00');
        this.horaLlegada.set(sol.horaVisita || this.horaActual());
        this.escuela.set(sol.solicitante || '');
        this.nivel.set(this.capitalizar(sol.nivel || sol.escuela || ''));
        this.estudiantes.set(this.aEntero(estReservados));
        this.padres.set(this.aEntero(sol.num_padres));
        this.docentes.set(this.aEntero(sol.num_maestros));
        this.guiaEducativo.set(this.guiaInicial() || sol.colaboradorNombre || localStorage.getItem('usuarioNombre') || '');
        this.guardarBorrador();
      },
      error: () => this.cargando.set(false)
    });
  }

  private construirPdfOficial(): jsPDF {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const folioTxt = this.folio() || 'S/F';

    // Encabezado institucional VIEP - BUAP
    doc.setFillColor(24, 53, 36);
    doc.rect(0, 0, 216, 30, 'F');
    doc.setFillColor(143, 186, 66);
    doc.rect(0, 30, 216, 2.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('FICHA DE RECEPCIÓN DEL GRUPO DE VISITANTES', 14, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('VIEP · Vicerrectoría de Investigación y Estudios de Posgrado', 14, 19);
    doc.text('Jardín Botánico Universitario BUAP · Área de Educación y Divulgación', 14, 25);

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(156, 7, 46, 16, 2, 2, 'F');
    doc.setTextColor(24, 53, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('FOLIO DE VISITA', 179, 12, { align: 'center' });
    doc.setFontSize(10.5);
    doc.setTextColor(30, 132, 69);
    doc.text(folioTxt, 179, 19, { align: 'center' });

    autoTable(doc, {
      startY: 40,
      theme: 'grid',
      styles: { fontSize: 10, cellPadding: 4, textColor: [28, 43, 36], lineColor: [180, 198, 184] },
      body: [
        [
          { content: 'FECHA:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          this.fecha(),
          { content: 'HORA RESERVADA:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          `${this.horaReservada()} hrs`,
          { content: 'HORA DE LLEGADA:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          `${this.horaLlegada()} hrs`
        ],
        [
          { content: 'ESCUELA:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          { content: this.escuela() || '—', colSpan: 3 },
          { content: 'NIVEL:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          this.nivel() || '—'
        ],
        [
          { content: 'ESTUDIANTES:', styles: { fontStyle: 'bold', fillColor: [244, 248, 245] } },
          { content: String(this.estudiantes()), styles: { halign: 'center', fontStyle: 'bold' } },
          { content: 'PADRES:', styles: { fontStyle: 'bold', fillColor: [244, 248, 245] } },
          { content: String(this.padres()), styles: { halign: 'center', fontStyle: 'bold' } },
          { content: 'DOCENTES (CORTESÍAS):', styles: { fontStyle: 'bold', fillColor: [244, 248, 245] } },
          { content: String(this.docentes()), styles: { halign: 'center', fontStyle: 'bold' } }
        ],
        [
          { content: 'TOTAL RECIBIDOS:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          { content: String(this.totalRecibidos()), styles: { halign: 'center', fontStyle: 'bold', fontSize: 12 } },
          { content: 'TOTAL PAGADOS:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          { content: String(this.totalPagados()), styles: { halign: 'center', fontStyle: 'bold', fontSize: 12 } },
          { content: 'CORTESÍAS:', styles: { fontStyle: 'bold', fillColor: [232, 245, 233] } },
          { content: String(this.docentes()), styles: { halign: 'center', fontStyle: 'bold', fontSize: 12 } }
        ],
        [
          { content: 'GUÍA EDUCATIVO:', styles: { fontStyle: 'bold', fillColor: [244, 248, 245] } },
          { content: this.guiaEducativo() || '—', colSpan: 5 }
        ]
      ]
    });

    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;

    // Recuadro de Firma (izquierda) y Sello del Área Administrativa (derecha)
    doc.setDrawColor(120, 145, 126);
    doc.roundedRect(14, y, 88, 42, 2, 2);
    doc.roundedRect(114, y, 88, 42, 2, 2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(24, 53, 36);
    doc.text('FIRMA', 58, y + 7, { align: 'center' });
    doc.text('SELLO (ÁREA ADMINISTRATIVA)', 158, y + 7, { align: 'center' });

    doc.line(24, y + 32, 92, y + 32);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(90, 105, 95);
    doc.text(this.guiaEducativo() || 'Guía Educativo / Profesor Responsable', 58, y + 37, { align: 'center' });
    doc.text('Sellar y regresar al instructor responsable', 158, y + 37, { align: 'center' });

    return doc;
  }

  private horaActual(): string {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  private capitalizar(texto: string): string {
    if (!texto) return '';
    return texto.charAt(0).toUpperCase() + texto.slice(1).toLowerCase();
  }
}