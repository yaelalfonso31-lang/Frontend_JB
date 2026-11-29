import { Component, ChangeDetectionStrategy, signal, computed, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type TipoServicioLogistico =
  | 'mantenimiento_preventivo'
  | 'mantenimiento_correctivo'
  | 'obra_civil'
  | 'servicio_especial';

type EstadoLogistico = 'pendiente' | 'en_proceso' | 'completado';

interface SolicitudServicioLogistico {
  id: number;
  folio_servicio: string;
  solicitud_visita_folio?: string | null;
  fecha_emision: string;
  fecha_servicio: string;
  area_solicitante: string;
  nombre_solicitante: string;
  tipo_servicio: TipoServicioLogistico;
  zona: string;
  descripcion: string;
  observaciones: string;
  estado: EstadoLogistico;
  correo_destino: string;
  enviado_correo: boolean;
}

interface ContactoDirectorio {
  id: number;
  nombre: string;
  area: string;
  correo: string;
}

@Component({
  selector: 'app-colaborador-instalaciones',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './instalaciones.html',
  styleUrl: './instalaciones.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Instalaciones implements OnInit {
  private http = inject(HttpClient);

  solicitudes = signal<SolicitudServicioLogistico[]>([]);
  contactosHorticultura = signal<ContactoDirectorio[]>([]);

  cantPendientes = computed(() => this.solicitudes().filter(r => r.estado === 'pendiente').length);
  cantEnProceso = computed(() => this.solicitudes().filter(r => r.estado === 'en_proceso').length);
  cantCompletados = computed(() => this.solicitudes().filter(r => r.estado === 'completado').length);

  mostrarModal = signal(false);
  folioVisita = signal('');
  fechaServicio = signal('');
  areaSolicitante = signal('Educación Ambiental y Divulgación');
  nombreSolicitante = signal('');
  tipoServicio = signal<TipoServicioLogistico>('servicio_especial');
  zona = signal('');
  descripcion = signal('');
  observaciones = signal('');
  correoDestino = signal('');
  enviarAlGuardar = signal(true);

  guardando = signal(false);
  enviandoId = signal<number | null>(null);
  estadoActualizando = signal<number | null>(null);
  errorMensaje = signal('');
  exitoMensaje = signal('');

  ngOnInit(): void {
    this.cargarSolicitudes();
    this.cargarContactosHorticultura();
  }

  cargarSolicitudes(): void {
    this.http.get<SolicitudServicioLogistico[]>('/api/servicios-logisticos').subscribe({
      next: (data) => this.solicitudes.set(data),
      error: (err) => {
        console.error('Error al cargar solicitudes de servicio:', err);
        this.errorMensaje.set('No se pudieron cargar las solicitudes de servicio.');
      }
    });
  }

  cargarContactosHorticultura(): void {
    this.http.get<ContactoDirectorio[]>('/api/directorio?area=horticultura_limpieza&solo_activos=true').subscribe({
      next: (data) => this.contactosHorticultura.set(data),
      error: () => this.contactosHorticultura.set([])
    });
  }

  abrirModal(): void {
    const manana = new Date();
    manana.setDate(manana.getDate() + 3);
    const fechaSugerida = manana.toISOString().slice(0, 10);

    this.folioVisita.set('');
    this.fechaServicio.set(fechaSugerida);
    this.areaSolicitante.set('Educación Ambiental y Divulgación');
    this.nombreSolicitante.set(localStorage.getItem('usuarioNombre') || '');
    this.tipoServicio.set('servicio_especial');
    this.zona.set('Primer círculo de bancas - Área del arboretum');
    this.descripcion.set('');
    this.observaciones.set('El servicio educativo de visita guiada dará inicio a las 09:00 hrs.');
    this.correoDestino.set(this.contactosHorticultura().map(c => c.correo).join(', '));
    this.enviarAlGuardar.set(true);
    this.errorMensaje.set('');
    this.mostrarModal.set(true);
  }

  cerrarModal(): void {
    this.mostrarModal.set(false);
  }

  guardarSolicitud(): void {
    if (!this.fechaServicio() || !this.descripcion().trim() || this.guardando()) {
      this.errorMensaje.set('Completa al menos la fecha del servicio y la descripción del trabajo solicitado.');
      return;
    }

    const payload = {
      solicitud_visita_folio: this.folioVisita().trim() || null,
      fecha_servicio: this.fechaServicio(),
      area_solicitante: this.areaSolicitante().trim() || 'Educación Ambiental y Divulgación',
      nombre_solicitante: this.nombreSolicitante().trim() || localStorage.getItem('usuarioNombre') || 'Área de Educación',
      tipo_servicio: this.tipoServicio(),
      zona: this.zona().trim(),
      descripcion: this.descripcion().trim(),
      observaciones: this.observaciones().trim(),
      correo_destino: this.correoDestino().trim(),
      enviar_correo: false // Lo enviamos con el PDF oficial adjunto justo después de crear
    };

    this.guardando.set(true);
    this.errorMensaje.set('');

    this.http.post<{ id: number; folio_servicio: string }>('/api/servicios-logisticos', payload).subscribe({
      next: (res) => {
        if (this.enviarAlGuardar()) {
          const registroTemp: SolicitudServicioLogistico = {
            id: res.id,
            folio_servicio: res.folio_servicio,
            solicitud_visita_folio: payload.solicitud_visita_folio,
            fecha_emision: new Date().toISOString().slice(0, 10),
            fecha_servicio: payload.fecha_servicio,
            area_solicitante: payload.area_solicitante,
            nombre_solicitante: payload.nombre_solicitante,
            tipo_servicio: payload.tipo_servicio,
            zona: payload.zona,
            descripcion: payload.descripcion,
            observaciones: payload.observaciones,
            estado: 'pendiente',
            correo_destino: payload.correo_destino,
            enviado_correo: true
          };
          this.enviarCorreoConPdf(registroTemp, () => {
            this.guardando.set(false);
            this.cargarSolicitudes();
            this.cerrarModal();
          });
        } else {
          this.guardando.set(false);
          this.cargarSolicitudes();
          this.cerrarModal();
          this.mostrarExito(`Solicitud #${res.folio_servicio} guardada correctamente.`);
        }
      },
      error: (err) => {
        console.error('Error al guardar solicitud:', err);
        this.guardando.set(false);
        this.errorMensaje.set(err?.error?.detail || 'No se pudo guardar la solicitud.');
      }
    });
  }

  enviarCorreoConPdf(srv: SolicitudServicioLogistico, onDone?: () => void): void {
    const doc = this.construirPdfOficial(srv);
    const pdfBlob = doc.output('blob');

    const formData = new FormData();
    formData.append('destinatarios', srv.correo_destino || this.contactosHorticultura().map(c => c.correo).join(', '));
    formData.append('archivo_pdf', pdfBlob, `Solicitud_Servicio_${srv.folio_servicio}.pdf`);

    this.enviandoId.set(srv.id);
    this.http.post<{ mensaje: string }>(`/api/servicios-logisticos/${srv.id}/enviar-correo`, formData).subscribe({
      next: (res) => {
        this.enviandoId.set(null);
        this.cargarSolicitudes();
        this.mostrarExito(res.mensaje || 'Correo con formato PDF enviado a Horticultura / Limpieza.');
        onDone?.();
      },
      error: (err) => {
        this.enviandoId.set(null);
        this.errorMensaje.set(err?.error?.detail || 'La solicitud se guardó, pero no se pudo enviar el correo.');
        onDone?.();
      }
    });
  }

  actualizarEstado(srv: SolicitudServicioLogistico, estado: EstadoLogistico): void {
    if (srv.estado === estado || this.estadoActualizando() !== null) return;
    this.errorMensaje.set('');
    this.estadoActualizando.set(srv.id);
    this.http.put(`/api/servicios-logisticos/${srv.id}/estado`, { estado }).subscribe({
      next: () => {
        this.solicitudes.update(lista => lista.map(item =>
          item.id === srv.id ? { ...item, estado } : item
        ));
        this.estadoActualizando.set(null);
      },
      error: () => {
        this.estadoActualizando.set(null);
        this.errorMensaje.set('No se pudo actualizar el estado.');
      }
    });
  }

  descargarSolicitudServicio(srv: SolicitudServicioLogistico): void {
    const doc = this.construirPdfOficial(srv);
    doc.save(`Solicitud_Servicio_${srv.folio_servicio}.pdf`);
  }

  descargarSolicitudActual(): void {
    if (!this.fechaServicio() || !this.descripcion().trim()) {
      this.errorMensaje.set('Completa la fecha del servicio y la descripción para generar el PDF.');
      return;
    }
    this.descargarSolicitudServicio({
      id: 0,
      folio_servicio: 'BORRADOR',
      solicitud_visita_folio: this.folioVisita() || null,
      fecha_emision: new Date().toISOString().slice(0, 10),
      fecha_servicio: this.fechaServicio(),
      area_solicitante: this.areaSolicitante(),
      nombre_solicitante: this.nombreSolicitante() || localStorage.getItem('usuarioNombre') || 'Área de Educación',
      tipo_servicio: this.tipoServicio(),
      zona: this.zona(),
      descripcion: this.descripcion(),
      observaciones: this.observaciones(),
      estado: 'pendiente',
      correo_destino: this.correoDestino(),
      enviado_correo: false
    });
  }

  etiquetaTipo(tipo: TipoServicioLogistico): string {
    return {
      mantenimiento_preventivo: 'Mantenimiento Preventivo',
      mantenimiento_correctivo: 'Mantenimiento Correctivo',
      obra_civil: 'Obra Civil / Construcción',
      servicio_especial: 'Servicio Especial'
    }[tipo];
  }

  private construirPdfOficial(srv: SolicitudServicioLogistico): jsPDF {
    const doc = new jsPDF();
    doc.setFillColor(24, 53, 36);
    doc.rect(0, 0, 210, 28, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('JARDÍN BOTÁNICO UNIVERSITARIO BUAP', 14, 12);
    doc.setFontSize(11);
    doc.text('SOLICITUD DE SERVICIO (APOYO LOGÍSTICO / HORTICULTURA)', 14, 21);

    doc.setFillColor(255, 255, 255);
    doc.roundedRect(162, 6, 36, 16, 2, 2, 'F');
    doc.setTextColor(24, 53, 36);
    doc.setFontSize(8);
    doc.text('FOLIO', 180, 11, { align: 'center' });
    doc.setFontSize(12);
    doc.text(srv.folio_servicio || 'S/N', 180, 18, { align: 'center' });

    const marca = (t: TipoServicioLogistico) => (srv.tipo_servicio === t ? '[ X ]' : '[   ]');

    autoTable(doc, {
      startY: 36,
      theme: 'grid',
      headStyles: { fillColor: [59, 125, 68], textColor: 255 },
      styles: { fontSize: 9.5, cellPadding: 3.5, textColor: [30, 45, 35] },
      columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold', fillColor: [244, 248, 245] } },
      head: [['DATOS DE LA SOLICITUD', 'DETALLE']],
      body: [
        ['Fecha de emisión', srv.fecha_emision],
        ['Fecha del servicio', srv.fecha_servicio],
        ['Área solicitante', srv.area_solicitante],
        ['Nombre del solicitante', srv.nombre_solicitante],
        ['Folio de visita asociado', srv.solicitud_visita_folio || 'N/A'],
        [
          'Tipo de servicio',
          `${marca('mantenimiento_preventivo')} Mantenimiento Preventivo   ${marca('mantenimiento_correctivo')} Mantenimiento Correctivo\n` +
          `${marca('obra_civil')} Obra Civil / Construcción   ${marca('servicio_especial')} Servicio Especial`
        ],
        ['Zona / Espacio requerido', srv.zona || 'Según descripción'],
        ['Descripción del trabajo solicitado', srv.descripcion],
        ['Observaciones', srv.observaciones || 'Sin observaciones adicionales']
      ]
    });

    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 26;
    doc.setDrawColor(80, 110, 82);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 55, 45);

    const firmas = [
      { x1: 14, x2: 56, label: 'Solicitante' },
      { x1: 61, x2: 103, label: 'Autoriza (Dirección /\nSría. Administrativa)' },
      { x1: 108, x2: 150, label: 'Revisa trabajo\nejecutado' },
      { x1: 155, x2: 196, label: 'Recibe trabajo' }
    ];

    for (const f of firmas) {
      doc.line(f.x1, y, f.x2, y);
      doc.text(f.label, (f.x1 + f.x2) / 2, y + 5, { align: 'center' });
    }

    return doc;
  }

  private mostrarExito(msg: string): void {
    this.exitoMensaje.set(msg);
    setTimeout(() => this.exitoMensaje.set(''), 4500);
  }
}