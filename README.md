# Restaurante Orígenes SV – Sistema ERP / POS

Sistema web integral de gestión empresarial (ERP) y punto de venta (POS) desarrollado para **Restaurante Orígenes SV** por el equipo **Cubo Rubik**. Este sistema permite administrar sucursales, control de acceso por roles con autenticación JWT, ventas en punto de venta, control de cajas y turnos, facturación con IVA, inventario, recetas, compras, proveedores, cuentas por pagar y planilla de empleados.

---

## 1. Equipo de Desarrollo (Cubo Rubik)

- **Aaron Eduardo Hidalgo Henríquez** — `00029624`
- **Gerardo Andrés Landaverry Huezo** — `00137224`
- **Diego Otoniel Méndez Cabrera** — `00010023`
- **Josué Francisco Peña Durán** — `00191223`
- **Moisés Natanael Pérez Hernández** — `00209423`
- **Kristen Nicole Cruz Rodríguez** — `00051524`
- **Fernando Josué Escamilla Rivera** — `00053324`
- **René Eduardo González Iraheta** — `00128624`

---

## 2. Tecnologías Utilizadas

| Capa / Módulo | Tecnologías | Función |
|---|---|---|
| **Base de Datos** | PostgreSQL, SQL (`core`), pgAdmin 4 | Almacenamiento relacional (30 tablas), integridad referencial y funciones almacenadas. |
| **Backend (API REST)** | Node.js, Express 5, `pg`, `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv` | Lógica de negocio, autenticación JWT, control de roles y exposición de endpoints REST. |
| **Frontend (Web)** | React 18, Vite 5, React Router DOM 6, Bootstrap 5, Reactstrap, Bootstrap Icons | Interfaz de usuario responsiva por módulo y rol operativo. |

---

## 3. Estructura del Repositorio

```text
ProyectoWEB-CuboRubik/
├── Backend/
│   ├── controllers/        # Lógica de negocio por módulo
│   ├── middlewares/        # Verificación JWT (verificarToken) y roles (permitirRoles)
│   ├── routes/             # Definición de los grupos de rutas REST
│   ├── services/           # Servicios auxiliares
│   ├── utils/              # Utilidades del servidor
│   ├── validators/         # Validaciones de entrada
│   ├── app.js              # Punto de entrada del servidor Express
│   └── generar_hashes.js   # Utilidad para generar contraseñas encriptadas
├── DB/
│   ├── diagrams/           # Diagramas entidad-relación
│   ├── queries/            # Consultas de verificación y apoyo
│   ├── schema/             # Scripts DDL numerados (00 al 17)
│   ├── seeds/              # Datos iniciales y de prueba (01 al 12)
│   └── setup.js            # Instalador automático de base de datos
├── Frontend/
│   ├── src/                # Componentes, vistas, rutas y servicios de React
│   ├── index.html          # Plantilla HTML principal
│   ├── package.json        # Dependencias y scripts del Frontend
│   └── vite.config.js      # Configuración de Vite
├── .gitignore
├── package.json            # Dependencias y scripts de Backend / DB
└── README.md               # Documentación general del proyecto
└── Seguimiento_actividades.xlsx    # Matriz de seguimiento y planificación de actividades
```

---

## 4. Requisitos e Instalación

### Requisitos previos
- **Git**
- **Node.js** (v18 o superior)
- **PostgreSQL** (v16 recomendado) y **pgAdmin 4**

### Paso 1. Clonar el repositorio
```bash
git clone [https://github.com/kristencr08/ProyectoWEB-CuboRubik.git](https://github.com/kristencr08/ProyectoWEB-CuboRubik.git)
cd ProyectoWEB-CuboRubik
```

### Paso 2. Instalar dependencias (Backend / DB y Frontend)
En la carpeta raíz del proyecto:
```bash
npm install
```
Luego, instalar las dependencias del Frontend:
```bash
cd Frontend
npm install
cd ..
```

### Paso 3. Configurar variables de entorno
Crear un archivo `.env` en la raíz del proyecto con los parámetros locales de PostgreSQL y seguridad JWT:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=tu_contraseña
DB_NAME=origenes_sv

PORT=3000
JWT_SECRET=tu_clave_secreta_jwt
```
*(Nota: El archivo `.env` está excluido en `.gitignore` y nunca debe subirse al repositorio).*

### Paso 4. Inicializar la Base de Datos
Ejecutar el instalador automático desde la raíz:
```bash
npm run db:setup
```
*(Equivalente a `node DB/setup.js`).* Este script crea la base de datos `origenes_sv`, ejecuta los 18 scripts de esquema (`00` al `17`) dentro de transacciones seguras e inserta los 12 scripts de datos iniciales y de prueba (`01` al `12`). Al finalizar muestra: `INSTALACIÓN FINALIZADA CORRECTAMENTE`.

### Paso 5. Ejecutar el proyecto
1. **Levantar el Backend** (desde la raíz):
   ```bash
   node Backend/app.js
   ```
   El servidor quedará activo en `http://localhost:3000`.

2. **Levantar el Frontend** (en otra terminal):
   ```bash
   cd Frontend
   npm run dev
   ```
   La aplicación web quedará disponible en el puerto indicado por Vite (por defecto `http://localhost:5173`).

---

## 5. Arquitectura de Base de Datos (`core`)

La base de datos contiene **30 tablas** bajo el esquema `core` y la función almacenada `procesar_devolucion`, organizadas en:

- **Administración:** `sucursales`, `roles`, `usuarios`, `clientes`.
- **Operaciones del restaurante:** `productos`, `categorias`, `ingredientes`, `unidades_medida`, `recetas`.
- **Inventario y compras:** `existencias_productos`, `existencias_ingredientes`, `movimientos_inventario`, `proveedores`, `compras`, `detalles_compras`.
- **Ventas y facturación:** `ventas`, `detalles_ventas`, `metodos_pago`, `pagos`, `facturas`.
- **Administración de caja:** `cajas`, `turnos_caja`, `movimientos_caja`.
- **Devoluciones:** `devoluciones`, `detalles_devoluciones`, `pagos_devoluciones`.
- **Recursos humanos:** `empleados`, `planillas`, `detalles_planillas`.

### Reglas de negocio principales
- Cada usuario pertenece a una sucursal y tiene un único rol (`ADMINISTRADOR`, `GERENTE`, `CAJERO` o `COCINERO`).
- El inicio de sesión requiere selección de sucursal antes de emitir el token de sesión operativo (`tipo: 'sesion'`).
- Cada sucursal tiene una caja asignada y una caja puede tener diferentes turnos.
- Una venta genera su correspondiente factura; los precios se manejan sin IVA y el impuesto se calcula por separado.
- Los productos `ELABORADO` consumen ingredientes mediante recetas; los productos `DIRECTO` se compran terminados y se venden sin preparación.
- Se permiten múltiples métodos de pago (efectivo, tarjeta, Bitcoin y Chivo Wallet), incluyendo pagos divididos.
- Las devoluciones pueden ser parciales o completas, requieren autorización de `ADMINISTRADOR` o `GERENTE`, generan movimientos de egreso en caja cuando son en efectivo y no restauran automáticamente el inventario.

### Datos iniciales y de prueba incluidos
- **Sucursales:** Central, Norte.
- **Productos base:** Pupusa de queso (`PUP-001`, $1.00), Pupusa de frijol con queso (`PUP-002`, $1.25), Agua embotellada (`BEB-001`, $0.75), Gaseosa (`BEB-002`, $1.00).
- **Registros iniciales:** 2 sucursales, 4 usuarios, 4 productos, 4 ingredientes y 2 ventas de prueba.

### Consultas rápidas de verificación (pgAdmin 4)
```sql
-- Verificar las 30 tablas del esquema core
SELECT COUNT(*) AS total_tablas
FROM information_schema.tables
WHERE table_schema = 'core' AND table_type = 'BASE TABLE';

-- Verificar la función de devoluciones
SELECT routine_name
FROM information_schema.routines
WHERE specific_schema = 'core' AND routine_name = 'procesar_devolucion';

-- Verificar registros iniciales cargados
SELECT
    (SELECT COUNT(*) FROM core.sucursales) AS sucursales,
    (SELECT COUNT(*) FROM core.usuarios) AS usuarios,
    (SELECT COUNT(*) FROM core.productos) AS productos,
    (SELECT COUNT(*) FROM core.ingredientes) AS ingredientes,
    (SELECT COUNT(*) FROM core.ventas) AS ventas;
```

---

## 6. Documentación de Endpoints (API REST)

Todas las rutas bajo `/api/*` (excepto `/api/auth/login`) requieren el encabezado `Authorization: Bearer <token>` y haber completado la selección de sucursal.

### Autenticación (`/api/auth`)
| Método | Endpoint | Acceso | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/login` | Público | Valida credenciales y emite token provisional de selección de sucursal. |
| `GET` | `/api/auth/sucursales` | Token provisional | Lista las sucursales disponibles para el usuario. |
| `POST` | `/api/auth/seleccionar-sucursal` | Token provisional | Selecciona la sucursal activa y emite el JWT de sesión completo. |

### Perfil (`/api/perfil`)
| Método | Endpoint | Roles permitidos | Descripción |
|---|---|---|---|
| `GET` | `/api/perfil` | Todos los autenticados | Obtiene los datos del usuario y sucursal en sesión. |
| `GET` | `/api/perfil/turno-actual` | `ADMINISTRADOR`, `GERENTE`, `CAJERO` | Consulta el turno de caja activo del usuario. |

### Punto de Venta – POS (`/api/pos`)
| Método | Endpoint | Roles permitidos | Descripción |
|---|---|---|---|
| `GET` | `/api/pos/productos` | `GERENTE`, `CAJERO` | Lista productos disponibles para venta con precios y existencias. |
| `POST` | `/api/pos/pedido` | `GERENTE`, `CAJERO` | Registra un nuevo pedido/venta en la sucursal activa. |

### Caja y Cobros (`/api/caja`)
| Método | Endpoint | Roles permitidos | Descripción |
|---|---|---|---|
| `GET` | `/api/caja/contexto` | `ADMINISTRADOR`, `GERENTE`, `CAJERO` | Obtiene el estado de la caja y turno de la sucursal. |
| `POST` | `/api/caja/abrir` | Autenticado | Realiza la apertura de turno de caja con monto inicial. |
| `POST` | `/api/caja/:turnoId/movimientos` | Autenticado | Registra ingresos o egresos manuales en el turno. |
| `POST` | `/api/caja/:turnoId/solicitar-cierre` | Autenticado | Solicita el cierre del turno de caja. |
| `POST` | `/api/caja/:turnoId/autorizar-cierre` | Autenticado | Autoriza y finaliza el cierre de caja. |
| `GET` | `/api/caja/pedidos-pendientes` | `CAJERO` | Lista los pedidos pendientes de cobro. |
| `POST` | `/api/caja/:ventaId/pagar` | `CAJERO` | Registra el pago de una venta y genera su factura. |
| `GET` | `/api/caja/pedidos-listos-entrega` | `CAJERO` | Lista los pedidos listos para entregar. |
| `POST` | `/api/caja/:ventaId/entregar` | `CAJERO` | Confirma la entrega final del pedido al cliente. |

### Clientes y Facturación (`/api/clientes`, `/api/facturas`)
| Método | Endpoint | Roles permitidos | Descripción |
|---|---|---|---|
| `GET` | `/api/clientes` | `ADMINISTRADOR`, `GERENTE`, `CAJERO` | Consulta el catálogo de clientes registrados. |
| `POST` | `/api/clientes` | `ADMINISTRADOR`, `GERENTE`, `CAJERO` | Registra un nuevo cliente. |
| `GET` | `/api/facturas` | `ADMINISTRADOR`, `GERENTE`, `CAJERO` | Lista las facturas emitidas en la sucursal. |
| `GET` | `/api/facturas/:id` | `ADMINISTRADOR`, `GERENTE`, `CAJERO` | Consulta el detalle completo de una factura específica. |

### Inventario y Recetas (`/api/inventario`, `/api/recetas`)
| Método | Endpoint | Roles permitidos | Descripción |
|---|---|---|---|
| `GET` | `/api/inventario` | Autenticado | Consulta las existencias actuales de productos e ingredientes. |
| `GET` | `/api/inventario/alertas` | Autenticado | Lista productos o ingredientes por debajo del stock mínimo. |
| `GET` | `/api/inventario/movimientos` | Autenticado | Consulta el historial de movimientos de inventario. |
| `GET` | `/api/inventario/unidades` | Autenticado | Lista las unidades de medida disponibles. |
| `GET` | `/api/inventario/ingredientes` | Autenticado | Lista los ingredientes registrados. |
| `PUT` | `/api/inventario/stock-minimo` | `ADMINISTRADOR`, `GERENTE` | Define o actualiza el stock mínimo de un ítem. |
| `POST` | `/api/inventario/ajustes` | `ADMINISTRADOR`, `GERENTE` | Registra un ajuste manual de inventario. |
| `POST` | `/api/inventario/ingredientes` | `ADMINISTRADOR`, `GERENTE` | Crea un nuevo ingrediente. |
| `PUT` | `/api/inventario/ingredientes/:ingredienteId` | `ADMINISTRADOR`, `GERENTE` | Actualiza los datos de un ingrediente. |
| `GET` | `/api/recetas` | Autenticado | Lista todas las recetas registradas. |
| `GET` | `/api/recetas/:productoId` | Autenticado | Obtiene la receta e ingredientes de un producto. |
| `PATCH` | `/api/recetas/:productoId/estado` | `GERENTE`, `COCINERO` | Activa o desactiva la receta de un producto. |

### Proveedores, Compras y Cuentas por Pagar (`/api/proveedores`, `/api/compras`, `/api/cuentas-por-pagar`)
| Método | Endpoint | Roles permitidos | Descripción |
|---|---|---|---|
| `GET` | `/api/proveedores` | `GERENTE` | Lista los proveedores registrados. |
| `POST` | `/api/proveedores` | `GERENTE` | Registra un nuevo proveedor. |
| `PUT` | `/api/proveedores/:proveedorId` | `GERENTE` | Actualiza la información de un proveedor. |
| `GET` | `/api/compras` | `GERENTE` | Lista las órdenes de compra registradas. |
| `GET` | `/api/compras/:compraId` | `GERENTE` | Consulta el detalle de una compra específica. |
| `POST` | `/api/compras` | `GERENTE` | Registra una nueva compra en estado `PENDIENTE`. |
| `POST` | `/api/compras/:compraId/recibir` | `GERENTE` | Confirma recepción de compra, suma stock y genera cuenta por pagar. |
| `PATCH` | `/api/compras/:compraId/anular` | `GERENTE` | Anula una compra que aún esté en estado `PENDIENTE`. |
| `GET` | `/api/cuentas-por-pagar` | `GERENTE` | Lista las cuentas por pagar a proveedores. |
| `GET` | `/api/cuentas-por-pagar/resumen` | `GERENTE` | Obtiene el resumen de saldos pendientes por pagar. |
| `GET` | `/api/cuentas-por-pagar/:cxpId` | `GERENTE` | Consulta el detalle de una cuenta por pagar. |
| `POST` | `/api/cuentas-por-pagar/:cxpId/pagos` | `GERENTE` | Registra un abono o pago total a una cuenta por pagar. |

### Recursos Humanos y Planilla (`/api/nomina`)
| Método | Endpoint | Roles permitidos | Descripción |
|---|---|---|---|
| `POST` | `/api/nomina/empleados` | `ADMINISTRADOR` | Registra un nuevo empleado en el sistema. |
| `GET` | `/api/nomina/empleados/sucursal/:sucursalId` | Autenticado | Lista los empleados asignados a una sucursal. |
| `PATCH` | `/api/nomina/empleados/:empleadoId/desactivar` | `ADMINISTRADOR` | Desactiva a un empleado activo. |
| `GET` | `/api/nomina/planillas/sucursal/:sucursalId` | `ADMINISTRADOR`, `GERENTE` | Lista las planillas de una sucursal. |
| `POST` | `/api/nomina/planillas` | Autenticado | Crea una nueva planilla quincenal. |
| `POST` | `/api/nomina/planillas/:planillaId/detalles` | Autenticado | Genera los detalles y calcula deducciones de la planilla. |
| `GET` | `/api/nomina/planillas/:planillaId` | Autenticado | Consulta una planilla con sus detalles calculados. |
| `POST` | `/api/nomina/planillas/:planillaId/procesar` | Autenticado | Procesa y cierra el cálculo de la planilla. |
| `PATCH` | `/api/nomina/planillas/:planillaId/pagar` | Autenticado | Marca la planilla procesada como pagada. |