import { Component, ChangeDetectionStrategy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, RouterLink, RouterLinkActive, ActivatedRoute, Router } from '@angular/router';

type ColaboradorSection =
  | 'dashboard'
  | 'solicitudes'
  | 'checklists'
  | 'instalaciones'
  | 'calendario';

@Component({
  selector: 'app-colaborador',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './colaborador.html',
  styleUrl: './colaborador.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ColaboradorComponent implements OnInit {
  activeSection: ColaboradorSection = 'dashboard';

  // 👉 ESTA ES LA LÍNEA CLAVE QUE FALTA
  private router = inject(Router);

  constructor(private activatedRoute: ActivatedRoute) {}

  ngOnInit(): void {
    this.activatedRoute.firstChild?.url.subscribe(url => {
      if (url && url.length > 0) {
        const segment = url[0].path;
        if (
          segment === 'dashboard' ||
          segment === 'solicitudes' ||
          segment === 'checklists' ||
          segment === 'instalaciones' ||
          segment === 'calendario'
        ) {
          this.activeSection = segment as ColaboradorSection;
        }
      }
    });
  }

  cerrarSesion() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuarioRol');
    localStorage.removeItem('usuarioNombre'); 
    localStorage.removeItem('usuarioCorreo');
    this.router.navigate(['/login']);
  }
}
