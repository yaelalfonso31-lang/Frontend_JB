import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ChecklistRegistryService } from '../../colaborador/checklists/checklist-registry.service';
import { ProgramaActividadesService } from '../../reservas/Programa-servicio/programa-actividades.service';

interface GrupoDetalle {
  grado: string;
  alumnos: number;
}

interface Solicitud {
  id: number;
  solicitante: string;
  escuela: string;
  estadoEntidad?: string;
  municipio?: string;
  carrera?: string;
  temaVisitaTematica?: string;
  totalAlumnos?: number;
  detalleGrupos?: GrupoDetalle[];
  fechaVisita: string;
  horaVisita?: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada' | 'correccion';
  camposCorregir?: string[];
  comentarioEstado?: string;
  mensajeCorreccion?: string;
  mensajeRechazo?: string;
  numeroVisitantes: number;
  proposito: string;
  folio?: string;
  profesores?: string;
  telefonos?: string;
  correos?: string;
  comprobanteRuta?: string;
  montoPagado?: number;
  titularPago?: string;
  servicios?: string[] | string;
  services?: string[] | string;
  fecha?: string;
  hora?: string;
  horaTermino?: string;
  nivel?: string;
  grado?: string;
  num_grupos?: number;
  estudiantes_grupo?: number;
  num_maestros?: number;
  num_padres?: number;
}

@Component({
  selector: 'app-monitor-solicitudes',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './monitor-solicitudes.html',
  styleUrl: './monitor-solicitudes.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MonitorSolicitudesComponent implements OnInit {
  private http = inject(HttpClient);
  private checklistRegistry = inject(ChecklistRegistryService);
  private programaActividades = inject(ProgramaActividadesService);
  private router = inject(Router);

  solicitudes = signal<Solicitud[]>([]);
  filterFecha = signal('');
  filterEstado = signal<'todos' | 'aprobada' | 'pendiente' | 'rechazada' | 'correccion'>('todos');
  filterEscuela = signal<string>('todos');
  checklistSeleccionada = signal<Solicitud | null>(null);
  comentarioEstado = signal('');
  errorComentario = signal('');
  camposSeleccionados = signal<string[]>([]);

  readonly camposDisponibles = [
    { key: 'nombre_escuela', label: 'Nombre de la escuela', icon: 'bi-building-fill' },
    { key: 'nivel_educativo', label: 'Nivel educativo', icon: 'bi-mortarboard-fill' },
    { key: 'fecha', label: 'Fecha de visita', icon: 'bi-calendar-event-fill' },
    { key: 'hora_visita', label: 'Hora de visita', icon: 'bi-clock-fill' },
    { key: 'asistentes', label: 'Número de visitantes', icon: 'bi-people-fill' },
    { key: 'proposito', label: 'Propósito / Servicios', icon: 'bi-tree-fill' },
    { key: 'profesores', label: 'Profesor(es) responsable(s)', icon: 'bi-person-badge-fill' },
    { key: 'telefonos', label: 'Teléfono(s) de contacto', icon: 'bi-telephone-fill' },
    { key: 'correos', label: 'Correo(s) electrónico(s)', icon: 'bi-envelope-at-fill' },
    { key: 'titular_pago', label: 'Titular del pago', icon: 'bi-person-vcard-fill' },
    { key: 'monto_pagado', label: 'Monto pagado (MXN)', icon: 'bi-cash-coin' },
    { key: 'comprobante', label: 'Comprobante de pago', icon: 'bi-file-earmark-medical-fill' }
  ];

  ngOnInit(): void {
    this.cargarSolicitudes();
  }

  cargarSolicitudes(): void {
    this.http.get<Solicitud[]>('/api/monitor/solicitudes').subscribe({
      next: (data) => {
        this.solicitudes.set(data);
        for (const solicitud of data) {
          const servicios = this.getServices(solicitud);
          if (solicitud.folio && servicios.length) {
            this.checklistRegistry.registerSubmittedRequest({
              folio: solicitud.folio,
              school: solicitud.escuela || solicitud.solicitante,
              date: solicitud.fechaVisita,
              services: servicios,
              status: solicitud.estado
            });
          }
        }
      },
      error: (error) => console.error('Error al cargar el monitor:', error)
    });
  }

  get filteredSolicitudes(): Solicitud[] {
    return this.solicitudes().filter((solicitud) => {
      const matchFecha = !this.filterFecha() || solicitud.fechaVisita === this.filterFecha();
      const matchEstado = this.filterEstado() === 'todos' || solicitud.estado === this.filterEstado();
      const matchEscuela =
        this.filterEscuela() === 'todos' ||
        (solicitud.escuela || '').toLowerCase() === this.filterEscuela().toLowerCase();
      return matchFecha && matchEstado && matchEscuela;
    });
  }

  onFilterFecha(value: string): void {
    this.filterFecha.set(value);
  }

  onFilterEstado(value: 'todos' | 'aprobada' | 'pendiente' | 'rechazada' | 'correccion'): void {
    this.filterEstado.set(value);
  }

  onFilterEscuela(value: string): void {
    this.filterEscuela.set(value);
  }

  limpiarFiltros(): void {
    this.filterFecha.set('');
    this.filterEstado.set('todos');
    this.filterEscuela.set('todos');
  }

  etiquetaTema(tema?: string): string {
    const mapa: Record<string, string> = {
      paisajismo: 'Paisajismo',
      nuestros_arboles: 'Nuestros árboles',
      conservacion: '¿Qué es conservación y por qué conservar?'
    };
    const key = (tema || '').trim();
    return mapa[key] || key;
  }

  toggleCampoCorregir(key: string, checked: boolean): void {
    this.camposSeleccionados.update(actuales =>
      checked ? [...actuales, key] : actuales.filter(k => k !== key)
    );
    this.errorComentario.set('');
  }

  abrirChecklist(solicitud: Solicitud): void {
    this.checklistSeleccionada.set(solicitud);
    this.comentarioEstado.set(solicitud.mensajeCorreccion || solicitud.comentarioEstado || '');
    this.camposSeleccionados.set(solicitud.camposCorregir ?? []);
    this.errorComentario.set('');
  }

  checklistRoute(solicitud: Solicitud): string | null {
    if (!solicitud.folio || solicitud.estado !== 'aprobada') return null;

    const services = this.getServices(solicitud);
    if (!services.length) return null;
    if (services.includes('visita_tematica')) return '/administrador/checklist-visita-tematica';

    const hasWorkshop = services.some(service => !['visita_guiada', 'visita_tematica'].includes(service));
    if (hasWorkshop) return '/administrador/checklist-visita-taller';
    if (services.includes('visita_guiada')) return '/administrador/checklist-visita';
    return null;
  }

  programaButtonLabel(solicitud: Solicitud): string {
    return this.programaActividades.hasProgram(solicitud.id)
      ? 'Consultar programa para actividades del servicio'
      : 'Generar programa para actividades de servicio';
  }

  abrirPrograma(solicitud: Solicitud): void {
    if (solicitud.estado !== 'aprobada') return;

    const servicios = this.getServices(solicitud);
    const nivelYGrado = [solicitud.nivel || solicitud.escuela, solicitud.carrera, solicitud.grado]
      .filter(Boolean)
      .join(' - ');
    const estudiantes = solicitud.totalAlumnos
      ?? (solicitud.estudiantes_grupo !== undefined
        ? solicitud.estudiantes_grupo * (solicitud.num_grupos ?? 1)
        : solicitud.numeroVisitantes);

    const horaInicio = solicitud.hora || solicitud.horaVisita || '09:00';
    const [hh, mm] = horaInicio.split(':').map(Number);
    const horaFinDefault = !isNaN(hh) ? `${String(Math.min(hh + 2, 17)).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}` : '11:00';

    this.programaActividades.setContext({
      solicitudId: String(solicitud.id),
      estado: solicitud.estado,
      folio: solicitud.folio ?? '',
      escuela: solicitud.solicitante || solicitud.escuela,
      fecha: solicitud.fechaVisita || solicitud.fecha || '',
      horaInicio: horaInicio,
      horaTermino: solicitud.horaTermino || horaFinDefault,
      estudiantes,
      adultos: (solicitud.num_maestros ?? 0) + (solicitud.num_padres ?? 0),
      gradoEdades: nivelYGrado || solicitud.escuela,
      secciones: solicitud.num_grupos ?? 1,
      servicios
    });

    this.router.navigate(['/administrador/programa-servicio'], {
      queryParams: { solicitudId: solicitud.id }
    });
  }

  cerrarChecklist(): void {
    this.checklistSeleccionada.set(null);
    this.comentarioEstado.set('');
    this.camposSeleccionados.set([]);
    this.errorComentario.set('');
  }

  cambiarEstado(nuevoEstado: 'aprobada' | 'correccion' | 'rechazada'): void {
    const solicitudActual = this.checklistSeleccionada();
    if (!solicitudActual) return;

    const comentario = this.comentarioEstado().trim();

    if (nuevoEstado === 'correccion' && this.camposSeleccionados().length === 0) {
      this.errorComentario.set('Selecciona al menos un campo específico que el usuario deba corregir.');
      return;
    }

    if ((nuevoEstado === 'correccion' || nuevoEstado === 'rechazada') && !comentario) {
      this.errorComentario.set('Escribe las instrucciones o el motivo para informar a la persona solicitante.');
      return;
    }

    const campos = nuevoEstado === 'correccion' ? this.camposSeleccionados() : [];

    this.http.put(`/api/solicitudes/${solicitudActual.id}/estado`, {
      estado: nuevoEstado,
      motivo: comentario || null,
      campos_corregir: campos
    }).subscribe({
      next: () => {
        this.solicitudes.set(
          this.solicitudes().map((solicitud) =>
            solicitud.id === solicitudActual.id
              ? {
                ...solicitud,
                estado: nuevoEstado,
                comentarioEstado: comentario,
                mensajeCorreccion: nuevoEstado === 'correccion' ? comentario : '',
                mensajeRechazo: nuevoEstado === 'rechazada' ? comentario : '',
                camposCorregir: campos
              }
              : solicitud
          )
        );
        this.checklistRegistry.registerSubmittedRequest({
          folio: solicitudActual.folio ?? '',
          school: solicitudActual.escuela || solicitudActual.solicitante,
          date: solicitudActual.fechaVisita,
          services: this.getServices(solicitudActual),
          status: nuevoEstado
        });
        this.cerrarChecklist();
      },
      error: (err) => {
        console.error('Error al actualizar estado de solicitud:', err);
        this.errorComentario.set('No se pudo actualizar la solicitud. Intenta nuevamente.');
      }
    });
  }

  exportarPDF(): void {
    const rows = this.filteredSolicitudes.map((solicitud) => [
      solicitud.id, solicitud.solicitante, solicitud.escuela,
      solicitud.fechaVisita, solicitud.numeroVisitantes, solicitud.estado
    ]);
    const doc = new jsPDF();
    doc.text('Solicitudes de visitas', 14, 15);
    autoTable(doc, {
      head: [['#', 'Solicitante', 'Escuela', 'Fecha', 'Visitantes', 'Estado']],
      body: rows,
      startY: 22,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [16, 124, 94] }
    });
    doc.save('solicitudes.pdf');
  }

  exportarExcel(): void {
    const headers = ['#', 'Solicitante', 'Escuela', 'Fecha', 'Visitantes', 'Estado'];
    const rows = this.filteredSolicitudes.map((solicitud) => [
      solicitud.id, solicitud.solicitante, solicitud.escuela,
      solicitud.fechaVisita, solicitud.numeroVisitantes, solicitud.estado
    ]);
    this.descargarArchivo(
      [headers, ...rows].map((row) => row.join(',')).join('\n'),
      'solicitudes.xls',
      'application/vnd.ms-excel;charset=utf-8'
    );
  }

  exportarCSV(): void {
    const headers = ['#', 'Solicitante', 'Escuela', 'Fecha', 'Visitantes', 'Estado'];
    const rows = this.filteredSolicitudes.map((solicitud) => [
      solicitud.id, solicitud.solicitante, solicitud.escuela,
      solicitud.fechaVisita, solicitud.numeroVisitantes, solicitud.estado
    ]);
    const contenido = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    this.descargarArchivo(contenido, 'solicitudes.csv', 'text/csv;charset=utf-8;');
  }

  private descargarArchivo(contenido: string, nombre: string, tipo: string): void {
    const blob = new Blob([contenido], { type: tipo });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nombre;
    link.click();
    URL.revokeObjectURL(url);
  }

  private getServices(solicitud: Solicitud): string[] {
    const services = solicitud.servicios ?? solicitud.services ?? [];
    if (Array.isArray(services)) return services;
    try {
      const parsed: unknown = JSON.parse(services);
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      return services.split(',').map(service => service.trim()).filter(Boolean);
    }
    return [];
  }

  get estadisticas() {
    return {
      total: this.filteredSolicitudes.length,
      aprobadas: this.filteredSolicitudes.filter((s) => s.estado === 'aprobada').length,
      pendientes: this.filteredSolicitudes.filter((s) => s.estado === 'pendiente' || s.estado === 'correccion').length,
      rechazadas: this.filteredSolicitudes.filter((s) => s.estado === 'rechazada').length,
      totalVisitantes: this.filteredSolicitudes.reduce((total, s) => total + s.numeroVisitantes, 0)
    };
  }
}