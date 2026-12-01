import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HeaderComponent } from '../../shared/header/header';
import { FooterComponent } from '../../shared/footer/footer';

interface ServicioDestacado {
  titulo: string;
  subtitulo: string;
  descripcion: string;
  icono: string;
  etiqueta: string;
  imagen: string;
  fallback: string;
}

interface FotoGaleria {
  titulo: string;
  categoria: string;
  icono: string;
  imagen: string;
  fallback: string;
  destacada?: boolean;
}

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [CommonModule, HeaderComponent, FooterComponent],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InicioComponent {
  private router = inject(Router);

  readonly servicios: ServicioDestacado[] = [
    {
      titulo: 'Visita Guiada',
      subtitulo: 'Recorrido interpretativo',
      descripcion: 'Explora las colecciones biológicas del jardín acompañado por un guía especializado que adaptará el recorrido al nivel educativo de tu grupo.',
      icono: 'bi-compass-fill',
      etiqueta: 'Todos los niveles',
      imagen: '/assets/foto2.webp',
      fallback: '/assets/fondoJB.webp'
    },
    {
      titulo: 'Visita Temática',
      subtitulo: 'Enfoque curricular',
      descripcion: 'Recorridos especializados enfocados en temas específicos de botánica, ecología, evolución y conservación de especies endémicas.',
      icono: 'bi-flower1',
      etiqueta: 'Secundaria a Licenciatura',
      imagen: '/assets/detective4.webp',
      fallback: '/assets/fondoJB.webp'
    },
    {
      titulo: 'Talleres Educativos',
      subtitulo: 'Aprendizaje práctico',
      descripcion: 'Complementa tu visita con actividades prácticas como "Crea tu herbario", "De fósiles y plantas" y sesiones de "Horticultura".',
      icono: 'bi-mortarboard-fill',
      etiqueta: 'Práctico e interactivo',
      imagen: '/assets/plantasmedicinales.webp',
      fallback: '/assets/fondoJB.webp'
    }
  ];

  readonly galeria: FotoGaleria[] = [
    {
      titulo: 'Colecciones Botánicas al Aire Libre',
      categoria: 'Biodiversidad',
      icono: 'bi-tree-fill',
      imagen: '/assets/foto19.webp',
      fallback: '/assets/fondoJB.webp',
      destacada: true
    },
    {
      titulo: 'Jardín de Cactáceas y Suculentas',
      categoria: 'Zonas Áridas',
      icono: 'bi-brightness-high-fill',
      imagen: '/assets/fondoJB2.webp',
      fallback: '/assets/fondoJB.webp'
    },
    {
      titulo: 'Lago y Humedal Universitario',
      categoria: 'Ecosistemas Acuáticos',
      icono: 'bi-water',
      imagen: '/assets/foto8.webp',
      fallback: '/assets/fondoJB.webp'
    },
    {
      titulo: 'Aulas y Espacios para Talleres',
      categoria: 'Divulgación Científica',
      icono: 'bi-easel2-fill',
      imagen: '/assets/fondoJB.webp',
      fallback: '/assets/fondoJB.webp'
    }
  ];

  onImageError(event: Event, fallbackUrl: string): void {
    const imgElement = event.target as HTMLImageElement;
    if (imgElement && imgElement.src !== location.origin + fallbackUrl) {
      imgElement.src = fallbackUrl;
    }
  }

  irASolicitud(): void {
    this.router.navigate(['/solicitud-visita']);
  }

  irAEstadoSolicitud(): void {
    this.router.navigate(['/consultar-solicitud']);
  }

  irALogin(): void {
    this.router.navigate(['/login']);
  }

  irAReglamentoJardin(): void {
    this.router.navigate(['/reglamento-jardin']);
  }

  irAPreguntasFrecuentes(): void {
    this.router.navigate(['/preguntas-frecuentes']);
  }
}