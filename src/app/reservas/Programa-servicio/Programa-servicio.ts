import { Component, ChangeDetectionStrategy, inject, computed, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormArray, FormGroup, AbstractControl } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgOptimizedImage } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ProgramaActividadesService, ProgramaServicioData, ProgramaServicioRecord } from './programa-actividades.service';

type TipoBloque = 'tabla' | 'grupo';

interface LogoPdf {
  data: string;
  format: 'JPEG' | 'PNG';
  width: number;
  height: number;
}

@Component({
  selector: 'app-programa-servicio',
  standalone: true,
  imports: [ReactiveFormsModule, NgOptimizedImage],
  templateUrl: './Programa-servicio.html',
  styleUrl: './Programa-servicio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProgramaServicioComponent implements OnInit {
  private fb = inject(FormBuilder).nonNullable;
  private route = inject(ActivatedRoute);
  private programaStore = inject(ProgramaActividadesService);

  readonly solicitudId = this.route.snapshot.queryParamMap.get('solicitudId');
  readonly puedeGenerar = signal(false);
  readonly modoConsulta = signal(false);
  readonly estadoSolicitud = signal('');

  private regexNombres = /^[a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ\s.,#()–-]+$/;

  // ---------------------------------------------------------------------
  // Formulario principal: Datos Generales + Programa (bloques dinámicos)
  // ---------------------------------------------------------------------
  programaForm = this.fb.group({
    datosGenerales: this.fb.group({
      escuela: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150), Validators.pattern(this.regexNombres)]],
      fecha: ['', Validators.required],
      horaInicio: ['', Validators.required],
      horaTermino: ['', Validators.required],
      gradoEdades: ['', [Validators.required, Validators.maxLength(150)]],
      estudiantes: [null, [Validators.required, Validators.min(0), Validators.max(300)]],
      adultos: [null, [Validators.required, Validators.min(0), Validators.max(60)]],
      secciones: [null, [Validators.required, Validators.min(1), Validators.max(10)]],
      servicioEducativo: ['', Validators.required],
      folio: ['', [Validators.required, Validators.maxLength(20)]]
    }),
    bloques: this.fb.array<FormGroup>([])
  });

  formValues = toSignal(this.programaForm.valueChanges, { initialValue: this.programaForm.getRawValue() });

  totalPersonas = computed(() => {
    const dg = this.formValues().datosGenerales;
    return (dg?.estudiantes || 0) + (dg?.adultos || 0);
  });

  get datosGenerales(): FormGroup {
    return this.programaForm.get('datosGenerales') as FormGroup;
  }

  get bloques(): FormArray {
    return this.programaForm.get('bloques') as FormArray;
  }

  constructor() {
    // Sin bloques precargados - usuario los agrega según sea necesario
  }

  ngOnInit(): void {
    if (!this.solicitudId) return;

    const programaGuardado = this.programaStore.getProgram(this.solicitudId);
    if (programaGuardado) {
      this.cargarProgramaGuardado(programaGuardado);
      return;
    }

    const solicitud = this.programaStore.getContext(this.solicitudId);
    if (!solicitud || solicitud.estado !== 'aprobada') {
      this.programaForm.disable({ emitEvent: false });
      return;
    }

    this.estadoSolicitud.set(solicitud.estado);
    this.puedeGenerar.set(true);
    this.datosGenerales.patchValue({
      escuela: solicitud.escuela,
      fecha: solicitud.fecha,
      horaInicio: solicitud.horaInicio,
      horaTermino: solicitud.horaTermino,
      gradoEdades: solicitud.gradoEdades,
      estudiantes: solicitud.estudiantes,
      adultos: solicitud.adultos,
      secciones: solicitud.secciones,
      servicioEducativo: this.nombreServicios(solicitud.servicios),
      folio: solicitud.folio
    });
    this.agregarBloque('tabla');
  }

  // ---------------------------------------------------------------------
  // Bloques y filas del programa (FormArray anidado)
  // ---------------------------------------------------------------------
  crearFila(horario = '', lugar = '', actividad = '', responsables = ''): FormGroup {
    return this.fb.group({
      horario: [horario, Validators.required],
      lugar: [lugar],
      actividad: [actividad, Validators.required],
      responsables: [responsables]
    });
  }

  crearBloque(tipo: TipoBloque, titulo = '', filas: FormGroup[] = []): FormGroup {
    return this.fb.group({
      tipo: [tipo, Validators.required],
      titulo: [titulo, [Validators.required, Validators.maxLength(120)]],
      filas: this.fb.array(filas.length ? filas : [this.crearFila()])
    });
  }

  getFilas(bloque: AbstractControl): FormArray {
    return bloque.get('filas') as FormArray;
  }

  agregarBloque(tipo: TipoBloque) {
    const titulo = tipo === 'tabla' ? 'Nuevo bloque de actividades' : 'Grupo: ';
    this.bloques.push(this.crearBloque(tipo, titulo));
  }

  eliminarBloque(index: number) {
    if (this.bloques.length > 1) this.bloques.removeAt(index);
  }

  agregarFila(bloqueIndex: number) {
    this.getFilas(this.bloques.at(bloqueIndex) as FormGroup).push(this.crearFila());
  }

  eliminarFila(bloqueIndex: number, filaIndex: number) {
    const filas = this.getFilas(this.bloques.at(bloqueIndex) as FormGroup);
    if (filas.length > 1) filas.removeAt(filaIndex);
  }

  moverBloque(index: number, direccion: -1 | 1) {
    const destino = index + direccion;
    if (destino < 0 || destino >= this.bloques.length) return;
    const control = this.bloques.at(index);
    this.bloques.removeAt(index);
    this.bloques.insert(destino, control);
  }

  // ---------------------------------------------------------------------
  // Acciones
  // ---------------------------------------------------------------------
  async imprimirPrograma(): Promise<void> {
    if (!this.validarPrograma()) return;

    const ventana = window.open('', '_blank');
    if (!ventana) {
      alert('Permite las ventanas emergentes para abrir el formato de impresión.');
      return;
    }

    try {
      const doc = await this.crearDocumentoPdf();
      const url = URL.createObjectURL(doc.output('blob'));
      ventana.addEventListener('beforeunload', () => URL.revokeObjectURL(url), { once: true });
      ventana.location.href = url;
    } catch (error) {
      ventana.close();
      console.error('No fue posible preparar el programa para impresión.', error);
      alert('No fue posible preparar el programa para impresión. Verifica los logotipos y vuelve a intentarlo.');
    }
  }

  async descargarProgramaPDF(): Promise<void> {
    if (this.solicitudId && this.modoConsulta()) {
      if (!this.programaStore.downloadSavedPdf(this.solicitudId)) {
        alert('No se encontró el PDF guardado para esta solicitud.');
      }
      return;
    }

    if (this.solicitudId && !this.puedeGenerar()) {
      alert('El programa solo puede generarse para una solicitud aprobada.');
      return;
    }

    if (!this.validarPrograma()) return;

    try {
      const doc = await this.crearDocumentoPdf();
      const dg = this.datosGenerales.getRawValue();

      if (this.solicitudId) {
        const result = this.programaStore.saveProgram(
          this.solicitudId,
          this.estadoSolicitud(),
          this.programaForm.getRawValue() as ProgramaServicioData,
          doc.output('datauristring')
        );

        if (result !== 'guardado') {
          if (result === 'ya-generado') {
            const existing = this.programaStore.getProgram(this.solicitudId);
            if (existing) this.cargarProgramaGuardado(existing);
          }
          alert(result === 'ya-generado'
            ? 'El programa de esta solicitud ya fue generado. Se abrió en modo consulta.'
            : 'No fue posible guardar el programa. Verifica que la solicitud continúe aprobada.');
          return;
        }

        this.modoConsulta.set(true);
        this.puedeGenerar.set(false);
        this.programaForm.disable({ emitEvent: false });
      }

      doc.save(`Programa_Servicio_${dg.folio || this.solicitudId || 'sf'}.pdf`);
    } catch (error) {
      console.error('No fue posible generar el programa en PDF.', error);
      alert('No fue posible generar el PDF. Verifica los logotipos y vuelve a intentarlo.');
    }
  }

  private validarPrograma(): boolean {
    if (!this.programaForm.invalid) return true;

    this.programaForm.markAllAsTouched();
    alert('Revisa los campos marcados: hay datos incompletos en el Programa para Actividades de Servicio.');
    return false;
  }

  private async crearDocumentoPdf(): Promise<jsPDF> {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const logos = await Promise.all([
      this.cargarLogoPdf('assets/logo-BUAP.jpg'),
      this.cargarLogoPdf('assets/logo.jpg')
    ]);
    const [logoBuap, logoJardin] = logos;
    const anchoPagina = doc.internal.pageSize.getWidth();
    const altoPagina = doc.internal.pageSize.getHeight();
    const margen = 7;
    const colorBorde: [number, number, number] = [20, 20, 20];
    const colorEtiqueta: [number, number, number] = [216, 216, 216];
    const colorEncabezado: [number, number, number] = [185, 185, 185];
    const colorInicio: [number, number, number] = [135, 135, 135];

    const dibujarEncabezado = () => {
      const logoIzquierdo = this.ajustarLogo(logoBuap, 7, 7, 54, 22);
      const logoDerecho = this.ajustarLogo(logoJardin, anchoPagina - 7 - 34, 7, 34, 22);
      doc.addImage(logoBuap.data, logoBuap.format, ...logoIzquierdo);
      doc.addImage(logoJardin.data, logoJardin.format, ...logoDerecho);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(20, 20, 20);
      doc.setFontSize(10);
      doc.text('JARDÍN BOTÁNICO UNIVERSITARIO BUAP', anchoPagina / 2, 11, { align: 'center' });
      doc.text('ÁREA DE EDUCACIÓN Y DIVULGACIÓN', anchoPagina / 2, 16, { align: 'center' });
      doc.text('PROGRAMA PARA ACTIVIDADES DE SERVICIO', anchoPagina / 2, 21, { align: 'center' });
    };

    const tablaComun = {
      theme: 'grid' as const,
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        textColor: [20, 20, 20] as [number, number, number],
        lineColor: colorBorde,
        lineWidth: 0.3,
        cellPadding: 1.5,
        valign: 'middle' as const
      },
      headStyles: {
        fillColor: colorEncabezado,
        textColor: [20, 20, 20] as [number, number, number],
        fontStyle: 'bold' as const,
        halign: 'center' as const,
        lineColor: colorBorde,
        lineWidth: 0.3
      },
      margin: { top: 31, left: margen, right: margen, bottom: 8 },
      didDrawPage: dibujarEncabezado
    };

    dibujarEncabezado();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('DATOS GENERALES:', margen, 32);

    const dg = this.datosGenerales.getRawValue();
    const celdasEtiqueta = {
      fillColor: colorEtiqueta,
      fontStyle: 'bold' as const,
      halign: 'left' as const
    };
    const centro = { halign: 'center' as const };
    autoTable(doc, {
      ...tablaComun,
      startY: 34,
      columnStyles: Object.fromEntries(
        Array.from({ length: 14 }, (_, index) => [index, { cellWidth: (anchoPagina - margen * 2) / 14 }])
      ),
      body: [
        [
          { content: 'ESCUELA:', colSpan: 2, styles: celdasEtiqueta },
          { content: dg.escuela, colSpan: 4 },
          { content: 'INICIO', colSpan: 2, styles: celdasEtiqueta },
          { content: dg.horaInicio, colSpan: 1, styles: centro },
          { content: 'TÉRMINO:', colSpan: 3, styles: celdasEtiqueta },
          { content: dg.horaTermino, colSpan: 2, styles: centro }
        ],
        [
          { content: 'FECHA:', colSpan: 2, styles: celdasEtiqueta },
          { content: this.fechaEnEspanol(dg.fecha), colSpan: 4, styles: centro },
          { content: 'GRADO ESCOLAR O EDADES:', colSpan: 3, styles: celdasEtiqueta },
          { content: dg.gradoEdades, colSpan: 5, styles: centro }
        ],
        [
          { content: 'NÚMERO DE PERSONAS RESERVADAS:', colSpan: 3, styles: celdasEtiqueta },
          { content: 'ESTUDIANTES:', colSpan: 2, styles: celdasEtiqueta },
          { content: String(dg.estudiantes ?? 0), colSpan: 1, styles: centro },
          { content: 'ADULTOS:', colSpan: 2, styles: celdasEtiqueta },
          { content: `${dg.adultos ?? 0} maestros`, colSpan: 2, styles: centro },
          { content: 'SECCIONES A DIVIDIR EL GRUPO:', colSpan: 3, styles: celdasEtiqueta },
          { content: String(dg.secciones ?? 0), colSpan: 1, styles: centro }
        ],
        [
          { content: 'SERVICIO EDUCATIVO:', colSpan: 3, styles: celdasEtiqueta },
          { content: dg.servicioEducativo, colSpan: 7 },
          { content: 'FOLIO:', colSpan: 2, styles: celdasEtiqueta },
          { content: dg.folio, colSpan: 2 }
        ]
      ],
      didDrawPage: dibujarEncabezado
    });

    let cursorY = this.finalY(doc) + 9;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('PROGRAMA:', margen, cursorY);
    cursorY += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(this.fechaEnEspanol(dg.fecha), margen, cursorY);
    cursorY += 8;

    for (let index = 0; index < this.bloques.length; index++) {
      const bloque = this.bloques.at(index);
      const tipo = bloque.get('tipo')?.value as TipoBloque;

      if (tipo === 'grupo') {
        const grupos: AbstractControl[] = [];
        while (index < this.bloques.length && this.bloques.at(index).get('tipo')?.value === 'grupo') {
          grupos.push(this.bloques.at(index));
          index++;
        }
        index--;
        cursorY = this.dibujarBloquesGrupo(
          doc,
          grupos,
          cursorY,
          altoPagina,
          tablaComun,
          colorEncabezado,
          dibujarEncabezado
        );
        continue;
      }

      const titulo = String(bloque.get('titulo')?.value ?? '');
      const filas = (bloque.get('filas') as FormArray).getRawValue() as Array<{
        horario: string;
        lugar: string;
        actividad: string;
        responsables: string;
      }>;
      const compartido = /ambos grupos/i.test(titulo);
      const despedida = /despedida/i.test(titulo);
      const body = compartido || despedida
        ? filas.map(fila => [fila.horario, fila.actividad || fila.lugar])
        : filas.map(fila => [fila.horario, fila.lugar, fila.actividad]);

      cursorY = this.prepararBloque(doc, cursorY, altoPagina, dibujarEncabezado);
      autoTable(doc, {
        ...tablaComun,
        startY: cursorY,
        head: despedida
          ? []
          : compartido
          ? [[{ content: 'HORARIO', styles: { fillColor: colorEncabezado } }, {
            content: titulo,
            styles: { fillColor: colorEncabezado }
          }]]
          : [
            [{ content: titulo.toLocaleUpperCase(), colSpan: 3, styles: { fillColor: colorInicio } }],
            ['HORARIO', 'LUGAR', 'ACTIVIDAD']
          ],
        body,
        columnStyles: compartido || despedida
          ? { 0: { cellWidth: 38 }, 1: { cellWidth: anchoPagina - margen * 2 - 38 } }
          : { 0: { cellWidth: 38 }, 1: { cellWidth: 106 }, 2: { cellWidth: 'auto' } },
        didDrawPage: dibujarEncabezado
      });
      cursorY = this.finalY(doc) + 7;
    }

    return doc;
  }

  private dibujarBloquesGrupo(
    doc: jsPDF,
    grupos: AbstractControl[],
    cursorY: number,
    altoPagina: number,
    tablaComun: object,
    colorEncabezado: [number, number, number],
    dibujarEncabezado: () => void
  ): number {
    const anchoPagina = doc.internal.pageSize.getWidth();
    const margen = 7;
    const filasPorGrupo = grupos.map(grupo =>
      (grupo.get('filas') as FormArray).getRawValue() as Array<{
        horario: string;
        actividad: string;
        responsables: string;
      }>
    );
    const cantidadFilas = Math.max(...filasPorGrupo.map(filas => filas.length), 1);
    const titulos = grupos.map(grupo => String(grupo.get('titulo')?.value ?? 'Grupo'));
    const body = Array.from({ length: cantidadFilas }, (_, filaIndex) => {
      const horario = [...new Set(filasPorGrupo
        .map(filas => filas[filaIndex]?.horario)
        .filter((valor): valor is string => Boolean(valor)))].join('\n');
      return [
        horario,
        ...filasPorGrupo.map(filas => {
          const fila = filas[filaIndex];
          return fila
            ? [fila.actividad, this.formatearResponsables(fila.responsables)].filter(Boolean).join('\n')
            : '';
        })
      ];
    });
    const anchoHorario = 38;
    const anchoGrupo = (anchoPagina - margen * 2 - anchoHorario) / grupos.length;
    const columnStyles = Object.fromEntries([
      [0, { cellWidth: anchoHorario }],
      ...grupos.map((_, index) => [index + 1, { cellWidth: anchoGrupo }])
    ]);
    cursorY = this.prepararBloque(doc, cursorY, altoPagina, dibujarEncabezado);
    autoTable(doc, {
      ...(tablaComun as object),
      startY: cursorY,
      head: [['HORARIO', ...titulos]],
      body,
      columnStyles,
      headStyles: {
        fillColor: colorEncabezado,
        textColor: [20, 20, 20],
        fontStyle: 'bold',
        halign: 'center'
      },
      bodyStyles: { halign: 'center', valign: 'top', cellPadding: 2 },
      didDrawPage: dibujarEncabezado
    });
    return this.finalY(doc) + 7;
  }

  private prepararBloque(
    doc: jsPDF,
    cursorY: number,
    altoPagina: number,
    dibujarEncabezado: () => void
  ): number {
    if (cursorY <= altoPagina - 34) return cursorY;
    doc.addPage();
    dibujarEncabezado();
    return 34;
  }

  private finalY(doc: jsPDF): number {
    return (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0;
  }

  private fechaEnEspanol(fecha: string): string {
    if (!fecha) return '';
    const fechaLocal = new Date(`${fecha}T12:00:00`);
    const formato = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(fechaLocal).replace(',', '');
    return formato.charAt(0).toLocaleUpperCase() + formato.slice(1);
  }

  private async cargarLogoPdf(ruta: string): Promise<LogoPdf> {
    const respuesta = await fetch(new URL(ruta, document.baseURI));
    if (!respuesta.ok) throw new Error(`No se pudo cargar el logotipo: ${ruta}`);

    const archivo = await respuesta.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => typeof lector.result === 'string'
        ? resolve(lector.result)
        : reject(new Error(`No se pudo leer el logotipo: ${ruta}`));
      lector.onerror = () => reject(new Error(`No se pudo leer el logotipo: ${ruta}`));
      lector.readAsDataURL(archivo);
    });
    const imagen = new Image();
    imagen.src = data;
    await imagen.decode();
    const maxAnchoPx = ruta.includes('logo-BUAP') ? 640 : 420;
    const escala = Math.min(1, maxAnchoPx / imagen.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(imagen.naturalWidth * escala);
    canvas.height = Math.round(imagen.naturalHeight * escala);
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error(`No se pudo procesar el logotipo: ${ruta}`);
    contexto.fillStyle = '#fff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);
    const pixeles = contexto.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < pixeles.data.length; index += 4) {
      if (pixeles.data[index] < 18 && pixeles.data[index + 1] < 18 && pixeles.data[index + 2] < 18) {
        pixeles.data[index] = 255;
        pixeles.data[index + 1] = 255;
        pixeles.data[index + 2] = 255;
      }
    }
    contexto.putImageData(pixeles, 0, 0);

    return {
      data: canvas.toDataURL('image/jpeg', 0.9),
      format: 'JPEG',
      width: canvas.width,
      height: canvas.height
    };
  }

  private formatearResponsables(responsables: string): string {
    return responsables
      .split(/[,;\n]/)
      .map(nombre => nombre.trim())
      .filter(Boolean)
      .join('\n');
  }

  private ajustarLogo(
    logo: LogoPdf,
    x: number,
    y: number,
    anchoMaximo: number,
    altoMaximo: number
  ): [number, number, number, number] {
    const escala = Math.min(anchoMaximo / logo.width, altoMaximo / logo.height);
    const ancho = logo.width * escala;
    const alto = logo.height * escala;
    return [x + (anchoMaximo - ancho) / 2, y + (altoMaximo - alto) / 2, ancho, alto];
  }

  private cargarProgramaGuardado(record: ProgramaServicioRecord): void {
    this.estadoSolicitud.set(record.estado);
    this.datosGenerales.patchValue(record.programa.datosGenerales, { emitEvent: false });
    this.bloques.clear({ emitEvent: false });

    for (const bloque of record.programa.bloques) {
      const filas = bloque.filas.map(fila =>
        this.crearFila(fila.horario, fila.lugar, fila.actividad, fila.responsables)
      );
      this.bloques.push(this.crearBloque(bloque.tipo, bloque.titulo, filas), { emitEvent: false });
    }

    this.modoConsulta.set(true);
    this.puedeGenerar.set(false);
    this.programaForm.disable({ emitEvent: false });
  }

  private nombreServicios(servicios: string[]): string {
    const nombres: Record<string, string> = {
      visita_guiada: 'Visita guiada',
      visita_tematica: 'Visita temática',
      conociendo_medio_ambiente: 'Conociendo el medio ambiente',
      crea_herbario: 'Crea tu herbario',
      fosiles_plantas: 'De fósiles y plantas',
      detective_botanico: 'Detective botánico',
      horticultura: 'Horticultura',
      insectos: 'Insectos',
      lombricomposta: 'Lombricomposta',
      terrarios: 'Terrarios',
      colecta_plantas: 'Colecta de plantas',
      plantas_medicinales: 'Plantas medicinales'
    };

    return servicios.map(servicio => nombres[servicio] ?? servicio).join(', ');
  }
}
