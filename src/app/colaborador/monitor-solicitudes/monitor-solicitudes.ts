import { Component, ChangeDetectionStrategy, signal, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ChecklistRegistryService } from '../checklists/checklist-registry.service';
import { ProgramaActividadesService } from '../../reservas/Programa-servicio/programa-actividades.service';

interface GrupoDetalle {
  grado: string;
  alumnos: number;
}

interface Solicitud {
  id: number;
  solicitante: string;
  escuela: string;
  nivel?: string;
  grado?: string;
  carrera?: string;
  estadoEntidad?: string;
  municipio?: string;
  temaVisitaTematica?: string;
  totalAlumnos?: number;
  detalleGrupos?: GrupoDetalle[];
  fechaVisita: string;
  fecha?: string;
  horaVisita?: string;
  hora?: string;
  horaTermino?: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada' | 'correccion';
  comentarioEstado?: string;
  mensajeCorreccion?: string;
  camposCorregir?: string[];
  mensajeRechazo?: string;
  numeroVisitantes: number;
  num_grupos?: number;
  estudiantes_grupo?: number;
  num_maestros?: number;
  num_padres?: number;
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
}

@Component({
  selector: 'app-monitor-solicitudes',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './monitor-solicitudes.html',
  styleUrl: './monitor-solicitudes.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MonitorSolicitudes implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  private checklistRegistry = inject(ChecklistRegistryService);
  private programaActividades = inject(ProgramaActividadesService);

  solicitudes = signal<Solicitud[]>([]);

  filterFecha = signal('');
  filterEstado = signal<'todos' | 'aprobada' | 'pendiente' | 'rechazada' | 'correccion'>('todos');
  filterEscuela = signal<string>('todos');

  solicitudSeleccionada = signal<Solicitud | null>(null);
  motivoCorreccion = signal('');
  errorComentario = signal('');
  camposSeleccionados = signal<string[]>([]);

  readonly camposDisponibles = [
    { key: 'nombre_escuela', label: 'Nombre de la escuela' },
    { key: 'nivel_educativo', label: 'Nivel educativo' },
    { key: 'fecha', label: 'Fecha de visita' },
    { key: 'hora_visita', label: 'Hora de visita' },
    { key: 'asistentes', label: 'Número de visitantes' },
    { key: 'proposito', label: 'Propósito / Servicios' },
    { key: 'profesores', label: 'Profesor(es) responsable(s)' },
    { key: 'telefonos', label: 'Teléfono(s) de contacto' },
    { key: 'correos', label: 'Correo(s) electrónico(s)' },
    { key: 'titular_pago', label: 'Titular del pago' },
    { key: 'monto_pagado', label: 'Monto pagado (MXN)' },
    { key: 'comprobante', label: 'Comprobante de pago' }
  ];

  ngOnInit(): void {
    this.cargarSolicitudes();
  }

  cargarSolicitudes(): void {
    this.http.get<Solicitud[]>('/api/monitor/solicitudes').subscribe({
      next: (data) => {
        this.solicitudes.set(data);
        for (const sol of data) {
          const servicios = this.servicesFor(sol);
          if (sol.folio && servicios.length) {
            this.checklistRegistry.registerSubmittedRequest({
              folio: sol.folio,
              school: sol.solicitante || sol.escuela,
              date: sol.fechaVisita,
              services: servicios,
              status: sol.estado
            });
          }
        }
      },
      error: (err) => console.error('Error al cargar el monitor:', err)
    });
  }

  get filteredSolicitudes(): Solicitud[] {
    return this.solicitudes().filter(s => {
      const matchFecha = !this.filterFecha() || s.fechaVisita === this.filterFecha();
      const matchEstado = this.filterEstado() === 'todos' || s.estado === this.filterEstado();
      const matchEscuela =
        this.filterEscuela() === 'todos' ||
        (s.escuela || '').toLowerCase() === this.filterEscuela().toLowerCase();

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

  checklistRoute(solicitud: Solicitud): string | null {
    if (!solicitud.folio || solicitud.estado !== 'aprobada') return null;

    const services = this.servicesFor(solicitud);
    if (!services.length) return null;
    if (services.includes('visita_tematica')) return '/colaborador/checklist-visita-tematica';

    const hasWorkshop = services.some(service => !['visita_guiada', 'visita_tematica'].includes(service));
    if (hasWorkshop) return '/colaborador/checklist-visita-taller';
    if (services.includes('visita_guiada')) return '/colaborador/checklist-visita';
    return null;
  }

  programaButtonLabel(solicitud: Solicitud): string {
    return this.programaActividades.hasProgram(solicitud.id)
      ? 'Consultar programa'
      : 'Generar programa';
  }

  abrirPrograma(solicitud: Solicitud): void {
    if (solicitud.estado !== 'aprobada') return;

    const servicios = this.servicesFor(solicitud);
    const nivelYGrado = [solicitud.nivel || solicitud.escuela, solicitud.carrera, solicitud.grado]
      .filter(Boolean)
      .join(' - ');
    const estudiantes = solicitud.totalAlumnos
      ?? (solicitud.estudiantes_grupo !== undefined
        ? solicitud.estudiantes_grupo * (solicitud.num_grupos ?? 1)
        : solicitud.numeroVisitantes);

    const horaInicio = solicitud.hora || solicitud.horaVisita || '09:00';
    const [hh, mm] = horaInicio.split(':').map(Number);
    const horaFinDefault = !isNaN(hh)
      ? `${String(Math.min(hh + 2, 17)).padStart(2, '0')}:${String(mm || 0).padStart(2, '0')}`
      : '11:00';

    this.programaActividades.setContext({
      solicitudId: String(solicitud.id),
      estado: solicitud.estado,
      folio: solicitud.folio ?? '',
      escuela: solicitud.solicitante || solicitud.escuela,
      fecha: solicitud.fechaVisita || solicitud.fecha || '',
      horaInicio,
      horaTermino: solicitud.horaTermino || horaFinDefault,
      estudiantes,
      adultos: (solicitud.num_maestros ?? 0) + (solicitud.num_padres ?? 0),
      gradoEdades: nivelYGrado || solicitud.escuela,
      secciones: solicitud.num_grupos ?? 1,
      servicios
    });

    this.router.navigate(['/colaborador/programa-servicio'], {
      queryParams: { solicitudId: solicitud.id }
    });
  }

  exportarPDF(): void {
    const rows = this.filteredSolicitudes.map((s) => [
      s.id, s.solicitante, s.escuela, s.fechaVisita, s.numeroVisitantes, s.estado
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
    doc.save('solicitudes_colaborador.pdf');
  }

  exportarExcel(): void {
    const headers = ['#', 'Solicitante', 'Escuela', 'Fecha', 'Visitantes', 'Estado'];
    const rows = this.filteredSolicitudes.map((s) => [
      s.id, s.solicitante, s.escuela, s.fechaVisita, s.numeroVisitantes, s.estado
    ]);
    this.descargarArchivo(
      [headers, ...rows].map((row) => row.join(',')).join('\n'),
      'solicitudes_colaborador.xls',
      'application/vnd.ms-excel;charset=utf-8'
    );
  }

  exportarCSV(): void {
    const headers = ['#', 'Solicitante', 'Escuela', 'Fecha', 'Visitantes', 'Estado'];
    const rows = this.filteredSolicitudes.map((s) => [
      s.id, s.solicitante, s.escuela, s.fechaVisita, s.numeroVisitantes, s.estado
    ]);
    const contenido = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    this.descargarArchivo(contenido, 'solicitudes_colaborador.csv', 'text/csv;charset=utf-8;');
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

  get estadisticas() {
    return {
      total: this.filteredSolicitudes.length,
      aprobadas: this.filteredSolicitudes.filter(s => s.estado === 'aprobada').length,
      pendientes: this.filteredSolicitudes.filter(s => s.estado === 'pendiente' || s.estado === 'correccion').length,
      rechazadas: this.filteredSolicitudes.filter(s => s.estado === 'rechazada').length,
      totalVisitantes: this.filteredSolicitudes.reduce((sum, s) => sum + s.numeroVisitantes, 0)
    };
  }

  toggleCampoCorregir(key: string, checked: boolean): void {
    this.camposSeleccionados.update(actuales =>
      checked ? [...actuales, key] : actuales.filter(k => k !== key)
    );
    this.errorComentario.set('');
  }

  abrirDetalle(solicitud: Solicitud): void {
    this.solicitudSeleccionada.set(solicitud);
    this.motivoCorreccion.set(solicitud.mensajeCorreccion || solicitud.comentarioEstado || '');
    this.camposSeleccionados.set(solicitud.camposCorregir ?? []);
    this.errorComentario.set('');
  }

  cerrarDetalle(): void {
    this.solicitudSeleccionada.set(null);
    this.motivoCorreccion.set('');
    this.camposSeleccionados.set([]);
    this.errorComentario.set('');
  }

  cambiarEstado(nuevoEstado: 'aprobada' | 'rechazada' | 'correccion'): void {
    const solicitud = this.solicitudSeleccionada();
    if (!solicitud) return;

    const comentario = this.motivoCorreccion().trim();

    if (nuevoEstado === 'correccion' && this.camposSeleccionados().length === 0) {
      this.errorComentario.set('Selecciona al menos un campo específico que el usuario deba corregir.');
      return;
    }

    if ((nuevoEstado === 'correccion' || nuevoEstado === 'rechazada') && !comentario) {
      this.errorComentario.set('Escribe las instrucciones o el motivo para informar a la persona solicitante.');
      return;
    }

    const campos = nuevoEstado === 'correccion' ? this.camposSeleccionados() : [];

    const payload = {
      estado: nuevoEstado,
      motivo: comentario || null,
      campos_corregir: campos
    };

    this.http.put(`/api/solicitudes/${solicitud.id}/estado-colaborador`, payload).subscribe({
      next: () => {
        this.solicitudes.update(lista =>
          lista.map(sol =>
            sol.id === solicitud.id
              ? {
                ...sol,
                estado: nuevoEstado,
                comentarioEstado: comentario,
                mensajeCorreccion: nuevoEstado === 'correccion' ? comentario : '',
                mensajeRechazo: nuevoEstado === 'rechazada' ? comentario : '',
                camposCorregir: campos
              }
              : sol
          )
        );

        if (solicitud.folio) {
          this.checklistRegistry.registerSubmittedRequest({
            folio: solicitud.folio,
            school: solicitud.solicitante || solicitud.escuela,
            date: solicitud.fechaVisita,
            services: this.servicesFor(solicitud),
            status: nuevoEstado
          });
        }

        this.cerrarDetalle();
      },
      error: (err) => {
        console.error('Error al actualizar estado:', err);
        this.errorComentario.set('No se pudo actualizar el estado. Intenta nuevamente.');
      }
    });
  }

  private servicesFor(solicitud: Solicitud): string[] {
    const rawServices = solicitud.servicios ?? solicitud.services ?? [];
    if (Array.isArray(rawServices)) return rawServices;
    try {
      const parsed: unknown = JSON.parse(rawServices);
      if (Array.isArray(parsed)) return parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      return String(rawServices).split(',').map(service => service.trim()).filter(Boolean);
    }
    return [];
  }
}