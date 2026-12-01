// =========================================================
// MENU Y PERMISOS DEL SISTEMA
// =========================================================
const TODOS_VENTA = ['ADMINISTRADOR', 'GERENTE', 'CAJERO'];
const GESTION = ['ADMINISTRADOR', 'GERENTE'];
const ADMIN_GERENTE = ['ADMINISTRADOR', 'GERENTE'];
export const GRUPOS = [

  // -------------------------------------------------------
  // OPERACION
  // -------------------------------------------------------
  {
    titulo: 'Operación',
    secciones: [
      {
        to: '/pos',
        label: 'Punto de venta',
        icono: 'bi-cart3',
        roles: ['GERENTE', 'CAJERO']
      },
      {
        to: '/facturas',
        label: 'Facturas',
        icono: 'bi-receipt',
        roles: TODOS_VENTA
      },
      {
        to: '/caja',
        label: 'Caja y turnos',
        icono: 'bi-cash-stack',
        roles: TODOS_VENTA
      },
    ],
  },

  // -------------------------------------------------------
  // PRODUCCION
  // -------------------------------------------------------
  {
    titulo: 'Producción',
    secciones: [
      {
        to: '/inventario',
        label: 'Inventario',
        icono: 'bi-box-seam',
        roles: [...ADMIN_GERENTE, 'COCINERO', 'CAJERO']
      },
      {
        to: '/recetas',
        label: 'Recetas',
        icono: 'bi-journal-text',
        roles: ['GERENTE', 'COCINERO']
      },
    ],
  },

  // -------------------------------------------------------
  // COMPRAS
  // -------------------------------------------------------
  // Este grupo completo queda disponible únicamente
  // para GERENTE. ADMINISTRADOR no verá ninguna opción.
  {
    titulo: 'Compras',
    secciones: [
      {
        to: '/compras',
        label: 'Compras',
        icono: 'bi-bag',
        roles: ['GERENTE']
      },
      {
        to: '/proveedores',
        label: 'Proveedores',
        icono: 'bi-truck',
        roles: ['GERENTE']
      },
      {
        to: '/cuentas-por-pagar',
        label: 'Cuentas por pagar',
        icono: 'bi-wallet2',
        roles: ['GERENTE']
      },
    ],
  },

  // -------------------------------------------------------
  // GESTION
  // -------------------------------------------------------
  {
    titulo: 'Gestión',
    secciones: [
      {
        to: '/rrhh',
        label: 'Equipo y nómina',
        icono: 'bi-people',
        roles: GESTION
      },
    ],
  },
];

// =========================================================
// LISTA PLANA DE SECCIONES
// =========================================================
export const SECCIONES = GRUPOS.flatMap(
  (grupo) => grupo.secciones
);

// =========================================================
// VALIDAR ACCESO A UNA RUTA
// =========================================================
export const puedeVer = (rol, ruta) => {
  const seccion = SECCIONES.find(
    (item) => item.to === ruta
  );
  return !!seccion && seccion.roles.includes(rol);
};

// =========================================================
// PRIMERA PANTALLA DESPUES DEL LOGIN
// =========================================================
export const rutaInicial = (rol) => {
  const primera = SECCIONES.find(
    (item) => item.roles.includes(rol)
  );
  return primera ? primera.to : '/login';
};