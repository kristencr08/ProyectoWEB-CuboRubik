const pool = require('../../DB/db');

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
const obtenerPedidosCocina = async () => {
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
     INNER JOIN core.detalle_ventas dv
       ON dv.venta_id = v.venta_id
     INNER JOIN core.productos p
       ON p.producto_id = dv.producto_id
     WHERE v.estado = 'PAGADA'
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

     ORDER BY v.fecha ASC`
  );
  return resultado.rows;
};


// =========================================================
// 2. INICIAR PREPARACION
// =========================================================
const iniciarPreparacion = async (ventaId, usuarioId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // -----------------------------------------------------
    // BLOQUEAR VENTA
    // -----------------------------------------------------
    const venta = await client.query(
      `SELECT
          venta_id,
          estado,
          estado_pedido
       FROM core.ventas
       WHERE venta_id = $1
       FOR UPDATE`,
      [ventaId]
    );
    if (venta.rowCount === 0) {
      throw crearError('El pedido no existe.', 404);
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

    // -----------------------------------------------------
    // COMPROBAR QUE EXISTA AL MENOS UN PRODUCTO ELABORADO
    // -----------------------------------------------------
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

    // -----------------------------------------------------
    // REGISTRAR INICIO
    // -----------------------------------------------------
    const actualizado = await client.query(
      `UPDATE core.ventas
       SET
          estado_pedido = 'EN_PREPARACION',
          usuario_preparacion_id = $1,
          fecha_inicio_preparacion = CURRENT_TIMESTAMP,
          fecha_listo = NULL
       WHERE venta_id = $2
         AND estado = 'PAGADA'
         AND estado_pedido = 'PENDIENTE_PREPARACION'
       RETURNING
          venta_id,
          estado_pedido,
          usuario_preparacion_id,
          fecha_inicio_preparacion`,
      [usuarioId, ventaId]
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
const marcarPedidoListo = async (ventaId, usuarioId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // -----------------------------------------------------
    // BLOQUEAR VENTA
    // -----------------------------------------------------
    const venta = await client.query(
      `SELECT
          venta_id,
          estado,
          estado_pedido,
          usuario_preparacion_id
       FROM core.ventas
       WHERE venta_id = $1
       FOR UPDATE`,
      [ventaId]
    );
    if (venta.rowCount === 0) {
      throw crearError('El pedido no existe.', 404);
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

    // -----------------------------------------------------
    // VALIDAR RESPONSABLE DE PREPARACION
    // -----------------------------------------------------
    if (
      String(datos.usuario_preparacion_id) !== String(usuarioId)
    ) {
      throw crearError(
        'Solo el cocinero que inició la preparación puede finalizarla.',
        403
      );
    }

    // -----------------------------------------------------
    // MARCAR COMO LISTO
    // -----------------------------------------------------
    const actualizado = await client.query(
      `UPDATE core.ventas
       SET
          estado_pedido = 'LISTO_PARA_ENTREGA',
          fecha_listo = CURRENT_TIMESTAMP
       WHERE venta_id = $1
         AND estado = 'PAGADA'
         AND estado_pedido = 'EN_PREPARACION'
       RETURNING
          venta_id,
          estado_pedido,
          usuario_preparacion_id,
          fecha_inicio_preparacion,
          fecha_listo`,
      [ventaId]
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