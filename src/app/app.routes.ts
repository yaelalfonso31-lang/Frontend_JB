import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';

function limpiarSesion(): void {
  localStorage.removeItem('token');
  localStorage.removeItem('usuarioRol');
  localStorage.removeItem('usuarioNombre');
  localStorage.removeItem('usuarioCorreo');
}

function esEntornoLocal(): boolean {
  return globalThis.location?.hostname === 'localhost' ||
    globalThis.location?.hostname === '127.0.0.1' ||
    globalThis.location?.hostname === '[::1]';
}

function esTokenVigente(token: string | null): boolean {
  if (!token) return false;
  try {
    const partes = token.split('.');
    if (partes.length !== 3) return false;
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      limpiarSesion();
      return false;
    }
    return true;
  } catch {
    limpiarSesion();
    return false;
  }
}

const adminGuard: CanActivateFn = () => {
  const router = inject(Router);
  if (esEntornoLocal()) {
    return true;
  }
  if (!esTokenVigente(localStorage.getItem('token'))) {
    return router.createUrlTree(['/login']);
  }
  const rol = localStorage.getItem('usuarioRol');
  if (rol !== 'admin' && rol !== 'administrador') {
    return router.createUrlTree(['/colaborador/dashboard']);
  }
  return true;
};

const colaboradorGuard: CanActivateFn = () => {
  const router = inject(Router);
  if (esEntornoLocal()) {
    return true;
  }
  if (!esTokenVigente(localStorage.getItem('token'))) {
    return router.createUrlTree(['/login']);
  }
  return true;
};

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./auth/login/login').then(m => m.LoginComponent)
  },
  {
    path: 'inicio',
    loadComponent: () => import('./pages/inicio/inicio').then(m => m.InicioComponent)
  },
  {
    path: 'solicitud-visita',
    loadComponent: () => import('./reservas/solicitud-wizard/solicitud-wizard').then(m => m.SolicitudWizardComponent)
  },
  {
    path: 'consultar-solicitud',
    loadComponent: () => import('./reservas/consultar-solicitud/consultar-solicitud').then(m => m.ConsultarSolicitudComponent)
  },
  {
    path: 'recuperar-contra',
    loadComponent: () => import('./auth/recuperar-contra/recuperar-contra').then(m => m.RecuperarContraComponent)
  },
  {
    path: 'registro-colaborador',
    loadComponent: () => import('./auth/registro-colaborador/registro-colaborador').then(m => m.RegistroColaboradorComponent)
  },
  {
    path: 'encuesta-satisfaccion',
    loadComponent: () => import('./encuestas/encuesta-satisfaccion/encuesta-satisfaccion').then(m => m.EncuestaSatisfaccionComponent)
  },
  {
    path: 'reglamento-jardin',
    loadComponent: () => import('./ayuda/reglamento-jardin/reglamento-jardin').then(m => m.ReglamentoJardinComponent)
  },
  {
    path: 'preguntas-frecuentes',
    loadComponent: () => import('./ayuda/preguntas-frecuentes/preguntas-frecuentes').then(m => m.PreguntasFrecuentesComponent)
  },
  {
    path: 'centro-ayuda',
    loadComponent: () => import('./ayuda/centro-ayuda/centro-ayuda').then(m => m.CentroAyudaComponent)
  },
  {
    path: 'servicios',
    loadComponent: () => import('./ayuda/servicios/servicios').then(m => m.Servicios)
  },
  {
    path: 'nosotros',
    loadComponent: () => import('./ayuda/nosotros/nosotros').then(m => m.Nosotros)
  },
  {
    path: 'administrador',
    canActivate: [adminGuard],
    loadComponent: () => import('./administrador/administrador').then(m => m.AdministradorComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./administrador/dashboard/dashboard').then(m => m.DashboardComponent)
      },
      {
        path: 'colaboradores',
        loadComponent: () => import('./administrador/gestion-colaboradores/lista-colaboradores/lista-colaboradores').then(m => m.ListaColaboradoresComponent)
      },
      {
        path: 'aprobacion',
        loadComponent: () => import('./administrador/gestion-colaboradores/aprobacion-colaboradores/aprobacion-colaboradores').then(m => m.AprobacionColaboradoresComponent)
      },
      {
        path: 'solicitudes',
        loadComponent: () => import('./administrador/monitor-solicitudes/monitor-solicitudes').then(m => m.MonitorSolicitudesComponent)
      },
      {
        path: 'programa-servicio',
        loadComponent: () => import('./reservas/Programa-servicio/Programa-servicio').then(m => m.ProgramaServicioComponent)
      },
      {
        path: 'evaluacion-servicios',
        loadComponent: () => import('./encuestas/evaluacion-servicios/evaluacion-servicios').then(m => m.EvaluacionServiciosComponent)
      },
      {
        path: 'instalaciones',
        loadComponent: () => import('./colaborador/instalaciones/instalaciones').then(m => m.Instalaciones)
      },
      {
        path: 'checklists',
        loadComponent: () => import('./colaborador/checklists/checklists').then(m => m.ChecklistsComponent)
      },
      {
        path: 'checklist-visita',
        loadComponent: () => import('./colaborador/checklist-visita/checklist-visita').then(m => m.ChecklistVisitaComponent)
      },
      {
        path: 'checklist-visita-taller',
        loadComponent: () => import('./colaborador/checklist-visita-taller/checklist-visita-taller').then(m => m.ChecklistVisitaTallerComponent)
      },
      {
        path: 'checklist-visita-tematica',
        loadComponent: () => import('./colaborador/checklist-visita-tematica/checklist-visita-tematica').then(m => m.ChecklistVisitaTematicaComponent)
      },
      {
        path: 'calendario',
        loadComponent: () => import('./administrador/calendario/calendario').then(m => m.AdministradorCalendarioComponent)
      },
      {
        path: 'configuracion',
        loadComponent: () => import('./administrador/configuracion-sistema/configuracion-sistema').then(m => m.ConfiguracionSistemaComponent)
      },
      {
        path: '',
        redirectTo: '/administrador/dashboard',
        pathMatch: 'full'
      }
    ]
  },
  {
    path: 'colaborador',
    canActivate: [colaboradorGuard],
    loadComponent: () => import('./colaborador/colaborador').then(m => m.ColaboradorComponent),
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./colaborador/dashboard/dashboard').then(m => m.Dashboard)
      },
      {
        path: 'solicitudes',
        loadComponent: () => import('./colaborador/monitor-solicitudes/monitor-solicitudes').then(m => m.MonitorSolicitudes)
      },
      {
        path: 'programa-servicio',
        loadComponent: () => import('./reservas/Programa-servicio/Programa-servicio').then(m => m.ProgramaServicioComponent)
      },
      {
        path: 'evaluacion-servicios',
        loadComponent: () => import('./encuestas/evaluacion-servicios/evaluacion-servicios').then(m => m.EvaluacionServiciosComponent)
      },
      {
        path: 'checklists',
        loadComponent: () => import('./colaborador/checklists/checklists').then(m => m.ChecklistsComponent)
      },
      {
        path: 'checklist-visita',
        loadComponent: () => import('./colaborador/checklist-visita/checklist-visita').then(m => m.ChecklistVisitaComponent)
      },
      {
        path: 'checklist-visita-taller',
        loadComponent: () => import('./colaborador/checklist-visita-taller/checklist-visita-taller').then(m => m.ChecklistVisitaTallerComponent)
      },
      {
        path: 'checklist-visita-tematica',
        loadComponent: () => import('./colaborador/checklist-visita-tematica/checklist-visita-tematica').then(m => m.ChecklistVisitaTematicaComponent)
      },
      {
        path: 'instalaciones',
        loadComponent: () => import('./colaborador/instalaciones/instalaciones').then(m => m.Instalaciones)
      },
      {
        path: 'calendario',
        loadComponent: () => import('./colaborador/calendario/calendario').then(m => m.Calendario)
      },
      {
        path: '',
        redirectTo: '/colaborador/dashboard',
        pathMatch: 'full'
      }
    ]
  },
  {
    path: '',
    redirectTo: '/inicio',
    pathMatch: 'full'
  },
  {
    path: '**',
    redirectTo: '/inicio'
  }
];
