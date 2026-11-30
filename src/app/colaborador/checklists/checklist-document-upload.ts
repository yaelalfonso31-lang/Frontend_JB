import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  input,
  OnChanges,
  OnDestroy,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import {
  ChecklistDocumentType,
  ChecklistDocumentUploadService,
  StoredChecklistDocument
} from './checklist-document-upload.service';

interface ChecklistDocumentView {
  id: string;
  name: string;
  size: number;
  url: string;
}

interface ContactoDirectorio {
  id: number;
  nombre: string;
  area: string;
  cargo: string;
  correo: string;
  activo: boolean;
}

interface HistorialEnvio {
  id: number;
  paso_id: string;
  destinatarios: string;
  asunto: string;
  adjuntos: string;
  enviado_por: string;
  fecha_envio: string;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const FILE_TYPES: Record<string, { mimeType: ChecklistDocumentType; signature: number[] }> = {
  '.pdf': { mimeType: 'application/pdf', signature: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  '.jpg': { mimeType: 'image/jpeg', signature: [0xff, 0xd8, 0xff] },
  '.jpeg': { mimeType: 'image/jpeg', signature: [0xff, 0xd8, 0xff] },
  '.png': { mimeType: 'image/png', signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }
};

@Component({
  selector: 'app-checklist-document-upload',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './checklist-document-upload.html',
  styleUrl: './checklist-document-upload.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChecklistDocumentUploadComponent implements OnChanges, OnDestroy {
  private documentService = inject(ChecklistDocumentUploadService);
  private http = inject(HttpClient);

  readonly checklistKey = input.required<string>();
  readonly folio = input.required<string>();
  readonly stepId = input.required<string>();
  readonly disabled = input(false);

  readonly documents = signal<ChecklistDocumentView[]>([]);
  readonly message = signal('');
  readonly error = signal('');

  // Estado del modal de envío de correo
  readonly mostrarModalCorreo = signal(false);
  readonly cargandoContactos = signal(false);
  readonly contactosDirectorio = signal<ContactoDirectorio[]>([]);
  readonly contactosSeleccionadosIds = signal<number[]>([]);
  readonly areasSugeridas = signal<string[]>([]);
  readonly correoExtra = signal('');
  readonly asuntoCorreo = signal('');
  readonly mensajeCorreo = signal('');
  readonly enviandoCorreo = signal(false);
  readonly errorCorreo = signal('');
  readonly historialPaso = signal<HistorialEnvio[]>([]);

  readonly correosDirectorioSeleccionados = computed(() => {
    const ids = new Set(this.contactosSeleccionadosIds());
    const correos = this.contactosDirectorio()
      .filter(c => ids.has(c.id))
      .map(c => c.correo.trim())
      .filter(Boolean);
    return Array.from(new Set(correos));
  });

  readonly totalDestinatarios = computed(() => {
    const extras = this.parsearCorreosExtra();
    return new Set([...this.correosDirectorioSeleccionados(), ...extras]).size;
  });

  readonly tieneSugeridos = computed(() =>
    this.contactosDirectorio().some(c => this.areasSugeridas().includes(c.area))
  );

  private storedRecords: StoredChecklistDocument[] = [];
  private objectUrls: string[] = [];
  private loadRevision = 0;

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.mostrarModalCorreo()) {
      this.cerrarModalCorreo();
    }
  }

  ngOnChanges(): void {
    void this.loadDocuments();
    this.cargarHistorialPaso();
  }

  ngOnDestroy(): void {
    this.revokeObjectUrls();
  }

  async onFilesSelected(event: Event): Promise<void> {
    const inputElement = event.target;
    if (!(inputElement instanceof HTMLInputElement)) return;

    this.message.set('');
    this.error.set('');
    const files = Array.from(inputElement.files ?? []);
    inputElement.value = '';
    const failures: string[] = [];
    let saved = 0;

    for (const file of files) {
      try {
        const type = await this.validateFile(file);
        await this.documentService.save(this.scope(), file, type);
        saved++;
      } catch (error) {
        failures.push(error instanceof Error ? `${file.name}: ${error.message}` : file.name);
      }
    }

    if (saved > 0) this.message.set(saved === 1 ? 'Documento agregado.' : `Se agregaron ${saved} documentos.`);
    if (failures.length > 0) this.error.set(failures.join(' '));
    if (saved > 0) await this.loadDocuments();
  }

  async removeDocument(document: ChecklistDocumentView): Promise<void> {
    this.message.set('');
    this.error.set('');
    try {
      await this.documentService.remove(document.id);
      this.message.set('Documento eliminado.');
      await this.loadDocuments();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo eliminar el documento.');
    }
  }

  abrirModalCorreo(): void {
    if (this.disabled()) return;
    this.errorCorreo.set('');
    this.correoExtra.set('');
    // Inicia sin contactos seleccionados para que el usuario elija solo los necesarios
    this.contactosSeleccionadosIds.set([]);

    const plantilla = this.plantillaPorPaso(this.stepId(), this.folio());
    this.areasSugeridas.set(plantilla.areas);
    this.asuntoCorreo.set(plantilla.asunto);
    this.mensajeCorreo.set(plantilla.mensaje);
    this.mostrarModalCorreo.set(true);
    this.cargandoContactos.set(true);

    this.http.get<ContactoDirectorio[]>('/api/directorio?solo_activos=true').subscribe({
      next: (contactos) => {
        this.cargandoContactos.set(false);
        this.contactosDirectorio.set(contactos);
      },
      error: () => {
        this.cargandoContactos.set(false);
        this.contactosDirectorio.set([]);
      }
    });
  }

  cerrarModalCorreo(): void {
    if (this.enviandoCorreo()) return;
    this.mostrarModalCorreo.set(false);
    this.errorCorreo.set('');
  }

  esContactoSeleccionado(contactoId: number): boolean {
    return this.contactosSeleccionadosIds().includes(contactoId);
  }

  esAreaSugerida(area: string): boolean {
    return this.areasSugeridas().includes(area);
  }

  toggleDestinatario(contactoId: number, checked: boolean): void {
    this.contactosSeleccionadosIds.update(lista =>
      checked
        ? Array.from(new Set([...lista, contactoId]))
        : lista.filter(id => id !== contactoId)
    );
    this.errorCorreo.set('');
  }

  seleccionarSugeridos(): void {
    const sugeridosIds = this.contactosDirectorio()
      .filter(c => this.areasSugeridas().includes(c.area))
      .map(c => c.id);
    this.contactosSeleccionadosIds.set(sugeridosIds);
    this.errorCorreo.set('');
  }

  limpiarDestinatarios(): void {
    this.contactosSeleccionadosIds.set([]);
    this.errorCorreo.set('');
  }

  async enviarPorCorreo(): Promise<void> {
    if (this.enviandoCorreo()) return;

    const destinatarios = Array.from(
      new Set([...this.correosDirectorioSeleccionados(), ...this.parsearCorreosExtra()])
    );

    if (destinatarios.length === 0) {
      this.errorCorreo.set('Selecciona al menos un contacto del directorio o escribe un correo válido.');
      return;
    }

    if (!this.asuntoCorreo().trim() || !this.mensajeCorreo().trim()) {
      this.errorCorreo.set('Completa el asunto y el mensaje antes de enviar.');
      return;
    }

    // Asegura tener los registros más recientes desde IndexedDB antes de armar el FormData
    let registros = this.storedRecords;
    if (registros.length === 0 && this.documents().length > 0) {
      try {
        registros = await this.documentService.list(this.scope());
        this.storedRecords = registros;
      } catch {
        registros = [];
      }
    }

    const formData = new FormData();
    formData.append('destinatarios', JSON.stringify(destinatarios));
    formData.append('asunto', this.asuntoCorreo().trim());
    formData.append('mensaje', this.mensajeCorreo().trim());
    formData.append('folio', this.folio().trim() || 'SIN-FOLIO');
    formData.append('paso_id', this.stepId().trim() || 'general');

    for (const rec of registros.slice(0, 5)) {
      if (!rec.blob || rec.blob.size === 0) continue;
      const archivoLimpio = new File(
        [rec.blob],
        rec.name,
        { type: rec.type || rec.blob.type || 'application/octet-stream' }
      );
      formData.append('archivos', archivoLimpio, archivoLimpio.name);
    }

    this.enviandoCorreo.set(true);
    this.errorCorreo.set('');

    this.http.post<{ mensaje: string }>('/api/checklists/enviar-correo', formData).subscribe({
      next: (res) => {
        this.enviandoCorreo.set(false);
        this.mostrarModalCorreo.set(false);
        this.message.set(res.mensaje || 'Correo enviado exitosamente.');
        this.cargarHistorialPaso();
      },
      error: (err) => {
        this.enviandoCorreo.set(false);
        console.error('Error al enviar correo del checklist:', err?.error || err);
        this.errorCorreo.set(this.formatearErrorBackend(err));
      }
    });
  }

  formatSize(size: number): string {
    return size < 1024 * 1024
      ? `${Math.max(1, Math.round(size / 1024))} KB`
      : `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  etiquetaArea(area: string): string {
    const mapa: Record<string, string> = {
      horticultura_limpieza: 'Horticultura / Limpieza',
      marketing: 'Marketing y RP',
      contabilidad: 'Contabilidad',
      dasu: 'DASU (Seguridad)',
      compras: 'Compras',
      administrativa: 'Administrativa',
      instructor: 'Instructor / Académico',
      otro: 'Otro'
    };
    return mapa[area] || area;
  }

  private parsearCorreosExtra(): string[] {
    return this.correoExtra()
      .replace(/;/g, ',')
      .split(',')
      .map(c => c.trim())
      .filter(c => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c));
  }

  private formatearErrorBackend(err: any): string {
    const detail = err?.error?.detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const mensajes = detail.map((item: any) => {
        const campo = Array.isArray(item?.loc) ? item.loc.slice(1).join('.') : 'datos';
        return `${campo}: ${item?.msg || 'formato inválido'}`;
      });
      return `Error de validación (422) — ${mensajes.join(' | ')}`;
    }
    return 'No se pudo enviar el correo. Verifica la configuración del servidor y los adjuntos.';
  }

  private cargarHistorialPaso(): void {
    const folio = this.folio()?.trim();
    if (!folio) {
      this.historialPaso.set([]);
      return;
    }
    this.http.get<HistorialEnvio[]>(`/api/checklists/historial-correos/${encodeURIComponent(folio)}`).subscribe({
      next: (lista) => {
        this.historialPaso.set(lista.filter(h => h.paso_id === this.stepId()));
      },
      error: () => this.historialPaso.set([])
    });
  }

  private plantillaPorPaso(stepId: string, folio: string): { areas: string[]; asunto: string; mensaje: string } {
    const f = folio || 'SIN-FOLIO';

    if (stepId === 'notificacion-8' || stepId === 'taller-notificacion-14' || stepId === 'tematica-notificacion-9') {
      return {
        areas: ['horticultura_limpieza'],
        asunto: `Solicitud de Servicio (Apoyo Logístico / Limpieza) - Folio ${f}`,
        mensaje: `Estimado equipo de Horticultura y Limpieza,\n\nAdjunto enviamos la Solicitud de Servicio correspondiente a la visita escolar con folio ${f}, solicitando el apoyo para la preparación y limpieza del área de círculos de bancas/mesas.\n\nAgradecemos de antemano su apoyo.`
      };
    }

    if (stepId === 'notificacion-10' || stepId === 'taller-notificacion-16' || stepId === 'tematica-notificacion-11') {
      return {
        areas: ['dasu'],
        asunto: `Oficio de Notificación de Visita Escolar (DASU) - Folio ${f}`,
        mensaje: `Estimado Director de la DASU,\n\nPor medio del presente adjuntamos el oficio informativo correspondiente a la visita escolar programada bajo el folio ${f}, con los datos de fecha, horario, institución y número de estudiantes.\n\nQuedamos atentos a cualquier indicación.`
      };
    }

    if (stepId === 'taller-notificacion-12') {
      return {
        areas: ['compras', 'administrativa'],
        asunto: `Solicitud de Compras de Material para Taller - Folio ${f}`,
        mensaje: `Estimado equipo de Compras / Administración,\n\nAdjuntamos el formato de Solicitud de Compras de material requerido para el taller educativo correspondiente al folio ${f}.\n\nSaludos cordiales.`
      };
    }

    if (stepId === 'notificacion-9' || stepId === 'taller-notificacion-15' || stepId === 'tematica-notificacion-10') {
      return {
        areas: ['marketing', 'instructor'],
        asunto: `Programa de Actividades de Servicio Educativo (PDF) - Folio ${f}`,
        mensaje: `Estimados,\n\nCompartimos adjunto el Programa para Actividades de Servicio en PDF correspondiente a la visita escolar con folio ${f}.\n\nPor favor confirmar de recibido.`
      };
    }

    return {
      areas: ['instructor', 'administrativa'],
      asunto: `Solicitud Interna de Servicios Educativos - Folio ${f}`,
      mensaje: `Estimado(a) responsable,\n\nAdjunto enviamos la documentación interna de servicios educativos correspondiente al folio ${f} para su conocimiento, firmas y confirmación de atención.\n\nSaludos cordiales.`
    };
  }

  private async validateFile(file: File): Promise<ChecklistDocumentType> {
    if (file.size === 0) throw new Error('El archivo está vacío.');
    if (file.size > MAX_FILE_SIZE) throw new Error('El tamaño máximo es 10 MB por archivo.');

    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    const definition = FILE_TYPES[extension];
    if (!definition) throw new Error('Solo se permiten archivos PDF, JPG/JPEG o PNG.');
    if (file.type && file.type !== definition.mimeType) {
      throw new Error('El tipo de archivo no coincide con su extensión.');
    }

    const bytes = new Uint8Array(await file.slice(0, definition.signature.length).arrayBuffer());
    if (!definition.signature.every((byte, index) => bytes[index] === byte)) {
      throw new Error('El contenido del archivo no corresponde a un PDF, JPG/JPEG o PNG válido.');
    }

    return definition.mimeType;
  }

  private async loadDocuments(): Promise<void> {
    const revision = ++this.loadRevision;
    this.revokeObjectUrls();
    this.message.set('');
    this.error.set('');

    try {
      const records = await this.documentService.list(this.scope());
      if (revision !== this.loadRevision) return;
      this.storedRecords = records;
      this.documents.set(records.map(record => this.toView(record)));
    } catch (error) {
      if (revision !== this.loadRevision) return;
      this.storedRecords = [];
      this.documents.set([]);
      this.error.set(error instanceof Error ? error.message : 'No se pudieron cargar los documentos.');
    }
  }

  private toView(record: StoredChecklistDocument): ChecklistDocumentView {
    const url = URL.createObjectURL(record.blob);
    this.objectUrls.push(url);
    return { id: record.id, name: record.name, size: record.size, url };
  }

  private scope(): string {
    return `${this.checklistKey()}|${this.folio()}|${this.stepId()}`;
  }

  private revokeObjectUrls(): void {
    for (const url of this.objectUrls) URL.revokeObjectURL(url);
    this.objectUrls = [];
  }
}