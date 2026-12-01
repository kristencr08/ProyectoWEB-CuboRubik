# Manual de usuario

## Sistema ERP/POS Restaurante Orígenes SV

**Versión:** 1.0  
**Fecha:** Noviembre de 2026  
**Asignatura:** Programación Web  
**Proyecto:** ERP y POS para Restaurante Orígenes SV

---

## 1. Propósito del sistema

**Restaurante Orígenes SV** es una aplicación web para administrar las operaciones principales de un restaurante con varias sucursales. Permite registrar ventas, emitir documentos fiscales, controlar inventario y recetas, gestionar proveedores y compras, administrar caja y turnos, llevar cuentas por pagar y generar nómina.

El manual explica cómo iniciar sesión y cómo utilizar las funciones disponibles para cada rol.

---

## 2. Requisitos

### Para usar la aplicación

- Computadora con navegador moderno: Google Chrome, Microsoft Edge o Firefox.
- Conexión a la red donde se encuentre el servidor.
- Usuario activo asignado por el administrador.
- Sucursal activa asignada al usuario.

### Para instalar el proyecto

- Git.
- Node.js.
- PostgreSQL.
- npm.

---

## 3. Instalación y ejecución

1. Clonar el repositorio:

   ```bash
   git clone URL_DEL_REPOSITORIO
   cd ProyectoWEB-CuboRubik
   ```

2. Instalar las dependencias raíz y del frontend:

   ```bash
   npm install
   cd Frontend
   npm install
   cd ..
   ```

3. Crear un archivo `.env` en la raíz del proyecto con los datos locales de PostgreSQL:

   ```env
   DB_HOST=localhost
   DB_PORT=5432
   DB_USER=postgres
   DB_PASSWORD=tu_contraseña
   DB_NAME=origenes_sv
   JWT_SECRET=una_clave_secreta
   PORT=3000
   ```

   No coloque contraseñas reales en GitHub ni comparta el archivo `.env`.

4. Ejecutar el instalador de la base de datos:

   ```bash
   node DB/setup.js
   ```

5. Iniciar el backend:

   ```bash
   node Backend/app.js
   ```

6. En otra terminal, iniciar el frontend:

   ```bash
   cd Frontend
   npm run dev
   ```

7. Abrir en el navegador la dirección que indique Vite, normalmente `http://localhost:5173`.

---

## 4. Inicio de sesión

1. Abra la pantalla de inicio de sesión.
2. Escriba su correo electrónico en **Correo**.
3. Escriba su contraseña en **Contraseña**.
4. Pulse **Iniciar sesión**.
5. Seleccione una sucursal disponible.
6. Espere a que el sistema muestre el menú correspondiente a su rol.

Si las credenciales son incorrectas, el sistema muestra un mensaje de error y permite intentar nuevamente.

### Cuentas de prueba incluidas

El proyecto contiene usuarios de ejemplo para pruebas:

| Usuario | Rol | Sucursal |
|---|---|---|
| `admin@origenes.test` | ADMINISTRADOR | Central |
| `gerente@origenes.test` | GERENTE | Norte |
| `cajero@origenes.test` | CAJERO | Central |
| `cocinero@origenes.test` | COCINERO | Norte |

Las contraseñas deben proporcionarse por el equipo responsable de la demostración o cambiarse en la base de datos. No se debe revelar una contraseña compartida en documentación pública.

---

## 5. Uso del menú

El menú lateral cambia según el rol:

| Rol | Operación | Producción | Compras | Gestión |
|---|---|---|---|---|
| ADMINISTRADOR | Sí | Sí | Sí | Sí |
| GERENTE | Sí | Sí | Sí | Sí |
| CAJERO | Sí | No | No | No |
| COCINERO | No | Sí | No | No |

En dispositivos móviles, pulse el botón de menú en la esquina superior izquierda.

Para finalizar una sesión, pulse **Salir** en la barra superior.

---

## 6. Punto de venta

**Acceso:** ADMINISTRADOR, GERENTE y CAJERO.

### 6.1 Registrar un pedido

1. Entre a **Punto de venta**.
2. Use el buscador para encontrar un producto.
3. También puede filtrar por categoría.
4. Pulse sobre una tarjeta de producto para añadir una unidad al pedido.
5. En el panel **Pedido**, use los controles `+` y `-` para modificar cantidades.

Los productos agotados aparecen deshabilitados o con la etiqueta **Agotado**.

### 6.2 Seleccionar el documento

- **Consumidor final:** para facturas sin datos fiscales detallados.
- **CCF:** para crédito fiscal. Debe seleccionar o registrar un cliente.

### 6.3 Registrar un cliente para CCF

1. Seleccione **CCF**.
2. Pulse **Registrar cliente** o seleccione uno existente.
3. Complete nombre, documento, teléfono y correo cuando corresponda.
4. Pulse **Guardar**.

### 6.4 Procesar el cobro

1. Confirme los productos y cantidades.
2. Seleccione el método de pago: efectivo, tarjeta, Bitcoin o Chivo Wallet.
3. Revise el subtotal, IVA del 13% y total.
4. Pulse **Cobrar**.
5. El sistema genera la venta y muestra el comprobante.

Si no existe un turno de caja abierto en la sucursal, el sistema impide cobrar y muestra una advertencia.

En el comprobante puede realizar una impresión desde el navegador.

---

## 7. Facturas emitidas

**Acceso:** ADMINISTRADOR, GERENTE y CAJERO.

### Consultar documentos

1. Entre a **Facturas**.
2. Use el buscador por número o cliente.
3. Filtre por **Todas**, **Consumidor final** o **CCF**.
4. Pulse sobre una fila para abrir el detalle.

### Ver e imprimir una factura

El detalle muestra cliente, sucursal, productos, cantidades, subtotal, IVA, total y métodos de pago.

Pulse **Imprimir** para abrir la ventana de impresión del navegador. Use **Cerrar** para volver a la lista.

---

## 8. Caja y turnos

**Acceso:** ADMINISTRADOR, GERENTE y CAJERO.

### 8.1 Abrir caja

Solo personal autorizado puede iniciar el turno.

1. Entre a **Caja y turnos**.
2. En **Abrir caja**, seleccione el cajero.
3. Seleccione el turno: MATUTINO, ENTRE TARDE o OTRO según las opciones disponibles.
4. Indique el monto inicial.
5. Pulse **Abrir turno**.

Una vez abierto, el cajero puede cobrar ventas y registrar movimientos.

### 8.2 Registrar un movimiento

1. Localice **Registrar movimiento**.
2. Seleccione el turno.
3. Seleccione `INGRESO` o `EGRESO`.
4. Indique el monto.
5. Escriba una descripción.
6. Pulse **Registrar**.

Los movimientos permiten documentar entradas y salidas distintas de las ventas.

### 8.3 Solicitar el cierre

1. En **Solicitar cierre**, seleccione el turno.
2. Escriba los montos contados para efectivo, tarjeta, Bitcoin y Chivo Wallet.
3. Pulse **Solicitar cierre**.

El turno pasa a solicitud de cierre. Un administrador o gerente puede autorizar el cierre cuando corresponda.

### 8.4 Revisar diferencias

Al cerrar el turno, el sistema compara los montos contados con los valores registrados y muestra el resultado. Si existe una diferencia, debe revisarse antes de finalizar.

---

## 9. Inventario

**Acceso:** ADMINISTRADOR, GERENTE y COCINERO. Las acciones de modificación requieren ADMINISTRADOR o GERENTE.

### Consultar existencias

1. Entre a **Inventario**.
2. En **Existencias**, revise artículos, existencias, mínimos y costos.
3. Use la búsqueda por nombre o código.
4. Filtre por ingredientes, productos de reventa o alertas.
5. Pulse **Ver solo esos** para mostrar únicamente artículos bajos o sin stock.

Los estados son:

- **OK:** existe suficiente stock.
- **BAJO:** el stock llegó al mínimo.
- **SIN STOCK:** no quedan unidades disponibles.

### Ajustar existencias

Disponible para ADMINISTRADOR y GERENTE.

1. Busque el artículo.
2. Pulse **Ajustar**.
3. Indique el tipo de ajuste y la cantidad.
4. Escriba una observación.
5. Confirme el ajuste.

Todos los ajustes deben tener una razón clara para facilitar la auditoría.

### Definir stock mínimo

1. Pulse **Mínimo** junto al artículo.
2. Escriba la cantidad mínima.
3. Guarde los cambios.

### Ingredientes

La pestaña **Ingredientes** permite listar y administrar los insumos utilizados en recetas.

### Movimientos

La pestaña **Movimientos** muestra entradas, egresos y ajustes registrados en el inventario.

---

## 10. Recetas

**Acceso:** ADMINISTRADOR, GERENTE y COCINERO. Crear, editar y cambiar estado requiere permisos de gestión.

### Consultar recetas

1. Entre a **Recetas**.
2. Busque por producto o código.
3. Filtre por **Todos**, **Con receta** o **Sin receta**.
4. Revise precio, costo, margen, cantidad de ingredientes y unidades que pueden prepararse.

### Crear o editar una receta

Disponible para ADMINISTRADOR y GERENTE.

1. Pulse **Crear receta** o **Editar** según corresponda.
2. Seleccione cada ingrediente.
3. Indique la cantidad y unidad requerida.
4. Añada o elimine líneas según sea necesario.
5. Pulse **Guardar**.

Cuando una venta contiene un producto elaborado, el sistema intenta descontar automáticamente los ingredientes definidos en su receta.

### Activar o desactivar una receta

1. Pulse el botón de estado junto al producto.
2. Confirme la acción.

Una receta inactiva no debe usarse para una venta de ese producto hasta que vuelva a activarse.

---

## 11. Proveedores

**Acceso:** ADMINISTRADOR y GERENTE.

### Registrar un proveedor

1. Entre a **Proveedores**.
2. Pulse **Nuevo proveedor**.
3. Complete el nombre y los datos disponibles.
4. Pulse **Guardar**.

### Editar o consultar proveedores

1. Use el buscador por nombre, documento o correo.
2. Filtre entre activos, inactivos y todos.
3. Pulse **Editar** para actualizar los datos.

---

## 12. Compras

**Acceso:** ADMINISTRADOR y GERENTE.

### Crear una compra

1. Entre a **Compras**.
2. Pulse **Nueva compra**.
3. Seleccione el proveedor.
4. Indique número de documento, fecha y días de crédito.
5. Añada cada artículo, indicando cantidad y costo.
6. Revise el IVA y el total.
7. Guarde la compra.

Una compra recién creada queda en estado **PENDIENTE** y no modifica el inventario hasta recibirla.

### Recibir una compra

1. Pulse sobre la compra pendiente.
2. Revise proveedor, artículos, cantidades y costos.
3. Confirme la recepción.

Al recibirla:

- Los insumos o productos entran al inventario.
- Se registran movimientos de entrada.
- Se genera una cuenta por pagar si existe crédito.

### Anular una compra

1. Abra el detalle de una compra que permita anulación.
2. Indique el motivo.
3. Confirme la acción.

No anule compras recibidas o procesadas sin autorización del administrador.

---

## 13. Cuentas por pagar

**Acceso:** ADMINISTRADOR y GERENTE.

### Consultar cuentas

1. Entre a **Cuentas por pagar**.
2. Revise los indicadores: saldo pendiente, vencido, por vencer y cuentas abiertas.
3. Busque por documento o proveedor.
4. Filtre por pendiente, parcial, pagada o vencida.

### Registrar un pago

1. Pulse sobre la cuenta.
2. Revise el total, el saldo y la fecha de vencimiento.
3. Pulse **Registrar pago**.
4. Indique monto, fecha, método y referencia si aplica.
5. Confirme.

El estado cambia automáticamente según el saldo:

- **PENDIENTE:** no tiene pagos.
- **PARCIAL:** el pago cubre solo una parte.
- **PAGADA:** el saldo queda en cero.

---

## 14. Equipo y nómina

**Acceso:** ADMINISTRADOR y GERENTE.

### 14.1 Registrar empleados

1. Entre a **Equipo y nómina**.
2. En la pestaña **Empleados**, pulse **Nuevo empleado**.
3. Complete nombre, documento, teléfono, correo, cargo, fecha de contratación y salario mensual.
4. Pulse **Guardar**.

### 14.2 Crear una planilla

1. En la pestaña **Planillas**, pulse **Nueva planilla**.
2. Escriba el nombre de la planilla.
3. Indique fecha de inicio y fecha de fin.
4. Añada observaciones si son necesarias.
5. Pulse **Crear**.

### 14.3 Generar, procesar y pagar

1. Abra la planilla creada.
2. Genere el detalle de empleados.
3. Revise salarios, ISSS 3%, AFP 7.25%, renta y totales.
4. Procesar la planilla.
5. Pagar la planilla únicamente después de confirmar los montos.

El sistema muestra el estado como borrador, procesada o pagada. Una vez pagada se puede consultar la boleta correspondiente.

---

## 15. Mensajes comunes

| Mensaje o situación | Acción recomendada |
|---|---|
| Credenciales incorrectas | Verifique correo y contraseña. |
| No hay sucursales disponibles | Solicite al administrador verificar las sucursales activas. |
| Se necesita abrir caja | Abra un turno desde **Caja y turnos**. |
| Producto agotado | Revise el inventario, ajuste existencias o registre una compra. |
| CCF sin cliente | Seleccione un cliente existente o regístrelo. |
| Compra pendiente sin recibir | Reciba la compra desde su detalle. |
| Error de conexión | Verifique que backend y PostgreSQL estén activos. |
| Sesión vencida | Inicie sesión nuevamente. |

---

## 16. Buenas prácticas

- No compartir usuarios ni contraseñas.
- Abrir caja al inicio del turno y cerrarla al final.
- Contar físicamente el efectivo antes de registrar el cierre.
- Mantener proveedores y empleados con datos actualizados.
- Registrar stock mínimo en insumos críticos.
- Crear recetas completas antes de vender productos elaborados.
- Recibir solamente compras que hayan sido entregadas y verificadas.
- Registrar observaciones y motivos de ajustes o anulaciones.
- Respaldar periódicamente la base de datos.
- Actualizar el sistema únicamente después de probar los cambios.

---

## 17. Solución de problemas

### El frontend no abre

1. Verifique que `npm install` se haya ejecutado dentro de `Frontend`.
2. Inicie el servidor con `npm run dev`.
3. Abra la dirección indicada por Vite.

### El backend no responde

1. Verifique que PostgreSQL esté iniciado.
2. Confirme los valores del archivo `.env`.
3. Inicie el backend con `node Backend/app.js`.
4. Compruebe que el puerto sea 3000 o el configurado.

### Los datos no se muestran

1. Actualice la página.
2. Verifique que haya iniciado sesión y seleccionado sucursal.
3. Revise el rol asignado.
4. Confirme que la base de datos fue creada con `node DB/setup.js`.

### Hay errores de conexión al API

1. Verifique que el backend esté ejecutándose.
2. En el frontend confirme que Vite redirige `/api` al puerto del backend.
3. Revise que no haya bloqueos de firewall o CORS.

---

## 18. Responsables y roles

| Rol | Responsabilidad principal |
|---|---|
| ADMINISTRADOR | Administración integral, configuración y aprobación. |
| GERENTE | Operaciones, compras, inventario, caja y nómina. |
| CAJERO | Ventas, facturas y operación de caja. |
| COCINERO | Consulta de inventario y recetas. |

---

## 19. Glosario

- **ERP:** sistema de planificación y administración de recursos empresariales.
- **POS:** punto de venta.
- **CCF:** Comprobante de Crédito Fiscal.
- **IVA:** Impuesto al Valor Agregado.
- **ISSS:** Instituto Salvadoreño del Seguro Social.
- **AFP:** Administradora de Fondos de Pensiones.
- **Sucursal:** ubicación física donde se realiza la operación.
- **Turno:** período de trabajo de caja asignado a un cajero.
- **Stock mínimo:** cantidad mínima antes de mostrar una alerta.
- **Cuenta por pagar:** deuda generada por una compra a crédito.

