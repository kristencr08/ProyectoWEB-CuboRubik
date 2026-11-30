
const pool = require('../../DB/db');
const { obtenerSucursalSeleccionada } = require('./contextoService');

// =========================================================
// UTILIDAD PARA ERRORES CONTROLADOS
// =========================================================
const crearError = (mensaje, status = 400) => {
  const error = new Error(mensaje);
  error.status = status;
  return error;
};

// =========================================================
// 1. CONSULTAR PEDIDOS PENDIENTES DE PREPARACION
// =========================================================
const obtenerPedidosCocina = async (usuarioId, sucursalId) => {
  await obtenerSucursalSeleccionada(pool, usuarioId, sucursalId);

  const resultado = await pool.query(
    `SELECT
        v.venta_id,
        v.turno_id,
        v.fecha,
        v.total,
        v.estado,
        v.estado_pedido,
        v.fecha_inicio_preparacion,
        COALESCE(
          json_agg(
            json_build_object(
              'producto_id', p.producto_id,
              'nombre', p.nombre,
              'tipo_producto', p.tipo_producto,
              'cantidad', dv.cantidad
            )
            ORDER BY p.nombre
          ) FILTER (WHERE dv.detalle_venta_id IS NOT NULL),
          '[]'::json
        ) AS detalles
     FROM core.ventas v
     INNER JOIN core.turnos_caja t
       ON t.turno_id = v.turno_id
     INNER JOIN core.cajas c
       ON c.caja_id = t.caja_id
     INNER JOIN core.detalle_ventas dv
       ON dv.venta_id = v.venta_id
     INNER JOIN core.productos p
       ON p.producto_id = dv.producto_id
     WHERE c.sucursal_id = $1
       AND v.estado = 'PAGADA'
       AND v.estado_pedido IN (
         'PENDIENTE_PREPARACION',
         'EN_PREPARACION'
       )
       AND p.tipo_producto = 'ELABORADO'
     GROUP BY
        v.venta_id,
        v.turno_id,
        v.fecha,
        v.total,
        v.estado,
        v.estado_pedido,
        v.fecha_inicio_preparacion
     ORDER BY v.fecha ASC`,
    [sucursalId]
  );

  return resultado.rows;
};

// =========================================================
// 2. INICIAR PREPARACION
// =========================================================
const iniciarPreparacion = async (ventaId, usuarioId, sucursalId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await obtenerSucursalSeleccionada(client, usuarioId, sucursalId);

    // BLOQUEAR VENTA Y COMPROBAR SU SUCURSAL
    const venta = await client.query(
      `SELECT
          v.venta_id,
          v.estado,
          v.estado_pedido
       FROM core.ventas v
       INNER JOIN core.turnos_caja t
         ON t.turno_id = v.turno_id
       INNER JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE v.venta_id = $1
         AND c.sucursal_id = $2
       FOR UPDATE OF v`,
      [ventaId, sucursalId]
    );

    if (venta.rowCount === 0) {
      throw crearError('El pedido no existe en la sucursal seleccionada.', 404);
    }

    const datos = venta.rows[0];

    if (datos.estado !== 'PAGADA') {
      throw crearError(
        'No se puede preparar un pedido que no esté pagado.',
        409
      );
    }

    if (datos.estado_pedido !== 'PENDIENTE_PREPARACION') {
      throw crearError(
        'El pedido no está pendiente de preparación.',
        409
      );
    }

    // COMPROBAR PRODUCTOS ELABORADOS
    const productos = await client.query(
      `SELECT COUNT(*)::INTEGER AS cantidad
       FROM core.detalle_ventas dv
       INNER JOIN core.productos p
         ON p.producto_id = dv.producto_id
       WHERE dv.venta_id = $1
         AND p.tipo_producto = 'ELABORADO'`,
      [ventaId]
    );

    if (productos.rows[0].cantidad === 0) {
      throw crearError(
        'El pedido no contiene productos que requieran preparación.',
        409
      );
    }

    // REGISTRAR INICIO
    const actualizado = await client.query(
      `UPDATE core.ventas v
       SET
          estado_pedido = 'EN_PREPARACION',
          usuario_preparacion_id = $1,
          fecha_inicio_preparacion = CURRENT_TIMESTAMP,
          fecha_listo = NULL
       WHERE v.venta_id = $2
         AND v.estado = 'PAGADA'
         AND v.estado_pedido = 'PENDIENTE_PREPARACION'
         AND EXISTS (
           SELECT 1
           FROM core.turnos_caja t
           INNER JOIN core.cajas c
             ON c.caja_id = t.caja_id
           WHERE t.turno_id = v.turno_id
             AND c.sucursal_id = $3
         )
       RETURNING
          v.venta_id,
          v.estado_pedido,
          v.usuario_preparacion_id,
          v.fecha_inicio_preparacion`,
      [usuarioId, ventaId, sucursalId]
    );

    if (actualizado.rowCount !== 1) {
      throw crearError(
        'No fue posible iniciar la preparación.',
        409
      );
    }

    await client.query('COMMIT');
    return actualizado.rows[0];

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;

  } finally {
    client.release();
  }
};

// =========================================================
// 3. MARCAR PEDIDO COMO LISTO
// =========================================================
const marcarPedidoListo = async (ventaId, usuarioId, sucursalId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await obtenerSucursalSeleccionada(client, usuarioId, sucursalId);

    // BLOQUEAR VENTA Y COMPROBAR SU SUCURSAL
    const venta = await client.query(
      `SELECT
          v.venta_id,
          v.estado,
          v.estado_pedido,
          v.usuario_preparacion_id
       FROM core.ventas v
       INNER JOIN core.turnos_caja t
         ON t.turno_id = v.turno_id
       INNER JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE v.venta_id = $1
         AND c.sucursal_id = $2
       FOR UPDATE OF v`,
      [ventaId, sucursalId]
    );

    if (venta.rowCount === 0) {
      throw crearError('El pedido no existe en la sucursal seleccionada.', 404);
    }

    const datos = venta.rows[0];

    if (datos.estado !== 'PAGADA') {
      throw crearError(
        'No se puede finalizar un pedido que no está pagado.',
        409
      );
    }

    if (datos.estado_pedido !== 'EN_PREPARACION') {
      throw crearError(
        'El pedido no está actualmente en preparación.',
        409
      );
    }

    // VALIDAR RESPONSABLE DE PREPARACION
    if (String(datos.usuario_preparacion_id) !== String(usuarioId)) {
      throw crearError(
        'Solo el cocinero que inició la preparación puede finalizarla.',
        403
      );
    }

    // MARCAR PEDIDO COMO LISTO
    const actualizado = await client.query(
      `UPDATE core.ventas v
       SET
          estado_pedido = 'LISTO_PARA_ENTREGA',
          fecha_listo = CURRENT_TIMESTAMP
       WHERE v.venta_id = $1
         AND v.estado = 'PAGADA'
         AND v.estado_pedido = 'EN_PREPARACION'
         AND EXISTS (
           SELECT 1
           FROM core.turnos_caja t
           INNER JOIN core.cajas c
             ON c.caja_id = t.caja_id
           WHERE t.turno_id = v.turno_id
             AND c.sucursal_id = $2
         )
       RETURNING
          v.venta_id,
          v.estado_pedido,
          v.usuario_preparacion_id,
          v.fecha_inicio_preparacion,
          v.fecha_listo`,
      [ventaId, sucursalId]
    );

    if (actualizado.rowCount !== 1) {
      throw crearError(
        'No fue posible finalizar la preparación.',
        409
      );
    }

    await client.query('COMMIT');
    return actualizado.rows[0];

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;

  } finally {
    client.release();
  }
};

// =========================================================
// EXPORTAR SERVICIOS
// =========================================================
module.exports = {
  obtenerPedidosCocina,
  iniciarPreparacion,
  marcarPedidoListo
};
