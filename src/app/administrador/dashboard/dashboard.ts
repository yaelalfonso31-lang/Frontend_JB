import { Component, ChangeDetectionStrategy, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpParams } from '@angular/common/http';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardComponent implements OnInit {
  private http = inject(HttpClient);

  metrics = signal({
    solicitudesMes: 0,
    solicitudesAprobadas: 0,
    solicitudesPendientes: 0,
    colaboradoresActivos: 0
  });

  readonly meses = [
    { valor: 1, nombre: 'Enero' }, { valor: 2, nombre: 'Febrero' },
    { valor: 3, nombre: 'Marzo' }, { valor: 4, nombre: 'Abril' },
    { valor: 5, nombre: 'Mayo' }, { valor: 6, nombre: 'Junio' },
    { valor: 7, nombre: 'Julio' }, { valor: 8, nombre: 'Agosto' },
    { valor: 9, nombre: 'Septiembre' }, { valor: 10, nombre: 'Octubre' },
    { valor: 11, nombre: 'Noviembre' }, { valor: 12, nombre: 'Diciembre' }
  ];

  mesSigi = signal<number>(new Date().getMonth() + 1);
  anioSigi = signal<number>(new Date().getFullYear());
  visitantesAnterior = signal<number | null>(null);
  incluirPendientes = signal<boolean>(false);
  generandoSigi = signal<boolean>(false);
  errorSigi = signal<string>('');

  ngOnInit(): void {
    this.cargarMetricas();
  }

  cargarMetricas(): void {
    this.http.get<any>('/api/dashboard/metricas').subscribe({
      next: (data) => {
        this.metrics.set({
          solicitudesMes: data.solicitudesMes || 0,
          solicitudesAprobadas: data.solicitudesAprobadas || 0,
          solicitudesPendientes: data.solicitudesPendientes || 0,
          colaboradoresActivos: data.colaboradoresActivos || 0
        });
      },
      error: (err) => {
        console.error('Error al conectar con la base de datos:', err);
      }
    });
  }

  descargarConcentradoSigi(): void {
    if (this.generandoSigi()) return;
    this.generandoSigi.set(true);
    this.errorSigi.set('');

    let params = new HttpParams()
      .set('mes', String(this.mesSigi()))
      .set('anio', String(this.anioSigi()))
      .set('incluir_pendientes', String(this.incluirPendientes()));

    if (this.visitantesAnterior() !== null && this.visitantesAnterior()! >= 0) {
      params = params.set('visitantes_anterior', String(this.visitantesAnterior()));
    }

    this.http.get('/api/reportes/concentrado-sigi', {
      params,
      responseType: 'blob'
    }).subscribe({
      next: (blob) => {
        this.generandoSigi.set(false);
        const mesNombre = (this.meses.find(m => m.valor === Number(this.mesSigi()))?.nombre || String(this.mesSigi())).toUpperCase();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${this.anioSigi()}_${mesNombre}_CONCENTRADO_SIGI.xlsx`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => {
        this.generandoSigi.set(false);
        console.error('Error al generar Excel SIGI:', err);
        this.errorSigi.set('No se pudo generar el archivo Excel SIGI. Verifica que el backend tenga openpyxl instalado.');
      }
    });
  }
}