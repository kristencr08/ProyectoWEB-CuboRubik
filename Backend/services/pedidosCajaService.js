
const pool = require('../../DB/db');
const {
  descontarStockVenta
} = require('./inventarioService');
const {
  obtenerSucursalSeleccionada
} = require('./contextoService');

// =========================================================
// UTILIDAD PARA ERRORES CONTROLADOS
// =========================================================
const crearError = (mensaje, status = 400) => {
  const error = new Error(mensaje);
  error.status = status;
  return error;
};

// =========================================================
// 1. CONSULTAR PEDIDOS PENDIENTES DE PAGO
// =========================================================
const obtenerPedidosPendientesPago = async (
  usuarioId,
  sucursalId
) => {
  await obtenerSucursalSeleccionada(
    pool,
    usuarioId,
    sucursalId
  );

  const resultado = await pool.query(
    `SELECT
        v.venta_id,
        v.turno_id,
        v.fecha,
        v.subtotal,
        v.iva,
        v.total,
        v.estado,
        v.estado_pedido,
        f.factura_id,
        f.tipo_documento,
        f.serie,
        f.numero,
        COALESCE(
          json_agg(
            json_build_object(
              'producto_id', p.producto_id,
              'nombre', p.nombre,
              'tipo_producto', p.tipo_producto,
              'cantidad', dv.cantidad,
              'precio_unitario', dv.precio_unitario,
              'subtotal_linea', dv.subtotal_linea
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
     LEFT JOIN core.facturas f
       ON f.venta_id = v.venta_id
     WHERE t.cajero_id = $1
       AND c.sucursal_id = $2
       AND t.estado = 'ABIERTO'
       AND t.fecha_cierre IS NULL
       AND v.estado = 'PENDIENTE'
       AND v.estado_pedido = 'PENDIENTE_PAGO'
     GROUP BY
        v.venta_id,
        v.turno_id,
        v.fecha,
        v.subtotal,
        v.iva,
        v.total,
        v.estado,
        v.estado_pedido,
        f.factura_id,
        f.tipo_documento,
        f.serie,
        f.numero
     ORDER BY v.fecha ASC`,
    [usuarioId, sucursalId]
  );

  return resultado.rows;
};

// =========================================================
// 2. REGISTRAR EL PAGO DE UN PEDIDO
// =========================================================
const registrarPagoPedido = async ({
  ventaId,
  usuarioId,
  sucursalId,
  metodoPago,
  referencia
}) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Validar que el usuario pueda trabajar
    // con la sucursal seleccionada.
    await obtenerSucursalSeleccionada(
      client,
      usuarioId,
      sucursalId
    );

    // -----------------------------------------------------
    // VALIDAR LA VENTA Y SU SUCURSAL
    // -----------------------------------------------------
    const ventaInicial = await client.query(
      `SELECT
          v.venta_id,
          v.turno_id
       FROM core.ventas v
       INNER JOIN core.turnos_caja t
         ON t.turno_id = v.turno_id
       INNER JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE v.venta_id = $1
         AND c.sucursal_id = $2`,
      [ventaId, sucursalId]
    );

    if (ventaInicial.rowCount === 0) {
      throw crearError('El pedido no existe en la sucursal seleccionada.', 404);
    }

    const turnoId = ventaInicial.rows[0].turno_id;

    // -----------------------------------------------------
    // BLOQUEAR TURNO Y VALIDAR CAJERO
    // -----------------------------------------------------
    const turno = await client.query(
      `SELECT
          t.turno_id,
          t.cajero_id,
          t.estado,
          c.sucursal_id
       FROM core.turnos_caja t
       INNER JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE t.turno_id = $1
         AND c.sucursal_id = $2
       FOR UPDATE OF t`,
      [turnoId, sucursalId]
    );

    if (turno.rowCount === 0) {
      throw crearError('El turno asociado al pedido no existe en esta sucursal.', 404);
    }

    const datosTurno = turno.rows[0];

    if (
      datosTurno.estado !== 'ABIERTO' ||
      datosTurno.cajero_id === null
    ) {
      throw crearError(
        'El turno no está abierto o no tiene cajero asignado.',
        409
      );
    }

    if (
      String(datosTurno.cajero_id) !== String(usuarioId)
    ) {
      throw crearError(
        'No puedes cobrar pedidos de un turno asignado a otro cajero.',
        403
      );
    }

    // -----------------------------------------------------
    // BLOQUEAR VENTA Y EVITAR PAGOS DUPLICADOS
    // -----------------------------------------------------
    const ventaResult = await client.query(
      `SELECT
          venta_id,
          turno_id,
          usuario_id,
          total,
          estado,
          estado_pedido
       FROM core.ventas
       WHERE venta_id = $1
         AND turno_id = $2
       FOR UPDATE`,
      [ventaId, turnoId]
    );

    if (ventaResult.rowCount === 0) {
      throw crearError('El pedido ya no está disponible.', 404);
    }

    const venta = ventaResult.rows[0];

    if (String(venta.turno_id) !== String(turnoId)) {
      throw crearError(
        'El turno del pedido ha cambiado.',
        409
      );
    }

    if (
      venta.estado !== 'PENDIENTE' ||
      venta.estado_pedido !== 'PENDIENTE_PAGO'
    ) {
      throw crearError(
        'El pedido ya fue pagado o no está pendiente de pago.',
        409
      );
    }

    const pagoExistente = await client.query(
      `SELECT pago_id
       FROM core.pagos
       WHERE venta_id = $1
       LIMIT 1`,
      [ventaId]
    );

    if (pagoExistente.rowCount > 0) {
      throw crearError(
        'El pedido ya tiene un pago registrado.',
        409
      );
    }

    // -----------------------------------------------------
    // VALIDAR MÉTODO DE PAGO
    // -----------------------------------------------------
    const metodoResult = await client.query(
      `SELECT metodo_pago_id, codigo
       FROM core.metodos_pago
       WHERE codigo = $1
         AND activo = TRUE`,
      [metodoPago]
    );

    if (metodoResult.rowCount === 0) {
      throw crearError(
        'El método de pago no existe o está inactivo.',
        400
      );
    }

    // -----------------------------------------------------
    // OBTENER DETALLES Y TIPO DE PRODUCTO
    // -----------------------------------------------------
    const detallesResult = await client.query(
      `SELECT
          dv.producto_id,
          dv.cantidad,
          p.tipo_producto
       FROM core.detalle_ventas dv
       INNER JOIN core.productos p
         ON p.producto_id = dv.producto_id
       WHERE dv.venta_id = $1
       ORDER BY dv.producto_id`,
      [ventaId]
    );

    if (detallesResult.rowCount === 0) {
      throw crearError(
        'El pedido no contiene productos.',
        409
      );
    }

    const detalles = detallesResult.rows.map(item => ({
      producto_id: item.producto_id,
      cantidad: Number(item.cantidad),
      tipo_producto: String(item.tipo_producto)
        .trim()
        .toUpperCase()
    }));

    // -----------------------------------------------------
    // REGISTRAR EL PAGO
    // -----------------------------------------------------
    const monto = Number(venta.total).toFixed(2);

    const pagoResult = await client.query(
      `INSERT INTO core.pagos (
          venta_id,
          metodo_pago_id,
          monto,
          referencia
       )
       VALUES ($1, $2, $3, $4)
       RETURNING pago_id, venta_id, metodo_pago_id,
                 monto, referencia, fecha_pago`,
      [
        ventaId,
        metodoResult.rows[0].metodo_pago_id,
        monto,
        referencia || null
      ]
    );

    // El trigger de la migración 14 se encarga de crear
    // el movimiento de caja si el método es EFECTIVO.

    // -----------------------------------------------------
    // DESCONTAR INVENTARIO DE LA SUCURSAL SELECCIONADA
    // -----------------------------------------------------
    const movimientos = await descontarStockVenta(
      client,
      {
        sucursalId: datosTurno.sucursal_id,
        usuarioId,
        ventaId,
        detalles
      }
    );

    // -----------------------------------------------------
    // DETERMINAR ESTADO OPERATIVO
    // -----------------------------------------------------
    const requiereCocina = detalles.some(
      item => item.tipo_producto === 'ELABORADO'
    );

    const estadoPedido = requiereCocina
      ? 'PENDIENTE_PREPARACION'
      : 'LISTO_PARA_ENTREGA';

    // -----------------------------------------------------
    // ACTUALIZAR ESTADO FINANCIERO Y OPERATIVO
    // -----------------------------------------------------
    const ventaActualizada = await client.query(
      `UPDATE core.ventas
       SET
          estado = 'PAGADA',
          estado_pedido = $1
       WHERE venta_id = $2
         AND turno_id = $3
         AND estado = 'PENDIENTE'
         AND estado_pedido = 'PENDIENTE_PAGO'
       RETURNING venta_id, estado, estado_pedido, total`,
      [
        estadoPedido,
        ventaId,
        turnoId
      ]
    );

    if (ventaActualizada.rowCount !== 1) {
      throw crearError(
        'No fue posible confirmar el pago del pedido.',
        409
      );
    }

    await client.query('COMMIT');

    return {
      pago: pagoResult.rows[0],
      venta: ventaActualizada.rows[0],
      inventario: movimientos,
      requiereCocina,
      estadoPedido
    };

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;

  } finally {
    client.release();
  }
};

// =========================================================
// 3. CONSULTAR PEDIDOS LISTOS PARA ENTREGA
// =========================================================
const obtenerPedidosListosEntrega = async (
  usuarioId,
  sucursalId
) => {
  await obtenerSucursalSeleccionada(
    pool,
    usuarioId,
    sucursalId
  );

  const resultado = await pool.query(
    `SELECT
        v.venta_id,
        v.turno_id,
        v.fecha,
        v.total,
        v.estado,
        v.estado_pedido,
        v.fecha_listo,
        f.factura_id,
        f.tipo_documento,
        f.serie,
        f.numero,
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
     LEFT JOIN core.facturas f
       ON f.venta_id = v.venta_id
     WHERE t.cajero_id = $1
       AND c.sucursal_id = $2
       AND t.estado = 'ABIERTO'
       AND t.fecha_cierre IS NULL
       AND v.estado = 'PAGADA'
       AND v.estado_pedido = 'LISTO_PARA_ENTREGA'
     GROUP BY
        v.venta_id,
        v.turno_id,
        v.fecha,
        v.total,
        v.estado,
        v.estado_pedido,
        v.fecha_listo,
        f.factura_id,
        f.tipo_documento,
        f.serie,
        f.numero
     ORDER BY v.fecha ASC`,
    [usuarioId, sucursalId]
  );

  return resultado.rows;
};

// =========================================================
// 4. CONFIRMAR ENTREGA DE UN PEDIDO
// =========================================================
const confirmarEntregaPedido = async ({
  ventaId,
  usuarioId,
  sucursalId
}) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await obtenerSucursalSeleccionada(
      client,
      usuarioId,
      sucursalId
    );

    // -----------------------------------------------------
    // IDENTIFICAR TURNO DE LA VENTA EN ESTA SUCURSAL
    // -----------------------------------------------------
    const ventaInicial = await client.query(
      `SELECT
          v.venta_id,
          v.turno_id
       FROM core.ventas v
       INNER JOIN core.turnos_caja t
         ON t.turno_id = v.turno_id
       INNER JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE v.venta_id = $1
         AND c.sucursal_id = $2`,
      [ventaId, sucursalId]
    );

    if (ventaInicial.rowCount === 0) {
      throw crearError('El pedido no existe en la sucursal seleccionada.', 404);
    }

    const turnoId = ventaInicial.rows[0].turno_id;

    // -----------------------------------------------------
    // BLOQUEAR TURNO Y VALIDAR CAJERO
    // -----------------------------------------------------
    const turno = await client.query(
      `SELECT
          t.turno_id,
          t.cajero_id,
          t.estado,
          c.sucursal_id
       FROM core.turnos_caja t
       INNER JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE t.turno_id = $1
         AND c.sucursal_id = $2
       FOR UPDATE OF t`,
      [turnoId, sucursalId]
    );

    if (turno.rowCount === 0) {
      throw crearError('El turno del pedido no existe en esta sucursal.', 404);
    }

    const datosTurno = turno.rows[0];

    if (
      datosTurno.estado !== 'ABIERTO' ||
      datosTurno.cajero_id === null
    ) {
      throw crearError(
        'El turno no está abierto o no tiene cajero asignado.',
        409
      );
    }

    if (
      String(datosTurno.cajero_id) !== String(usuarioId)
    ) {
      throw crearError(
        'No puedes entregar pedidos de otro cajero.',
        403
      );
    }

    // -----------------------------------------------------
    // BLOQUEAR Y VALIDAR VENTA
    // -----------------------------------------------------
    const venta = await client.query(
      `SELECT
          venta_id,
          turno_id,
          estado,
          estado_pedido,
          usuario_entrega_id
       FROM core.ventas
       WHERE venta_id = $1
         AND turno_id = $2
       FOR UPDATE`,
      [ventaId, turnoId]
    );

    if (venta.rowCount === 0) {
      throw crearError('El pedido ya no está disponible.', 404);
    }

    const datosVenta = venta.rows[0];

    if (datosVenta.estado !== 'PAGADA') {
      throw crearError(
        'No se puede entregar un pedido que no está pagado.',
        409
      );
    }

    if (datosVenta.estado_pedido !== 'LISTO_PARA_ENTREGA') {
      throw crearError(
        'El pedido todavía no está listo para entregar.',
        409
      );
    }

    if (
      String(datosVenta.turno_id) !== String(turnoId)
    ) {
      throw crearError(
        'El turno asociado al pedido no coincide.',
        409
      );
    }

    if (datosVenta.usuario_entrega_id !== null) {
      throw crearError(
        'El pedido ya tiene una entrega registrada.',
        409
      );
    }

    // -----------------------------------------------------
    // REGISTRAR ENTREGA
    // -----------------------------------------------------
    const actualizado = await client.query(
      `UPDATE core.ventas
       SET
          estado_pedido = 'ENTREGADO',
          usuario_entrega_id = $1,
          fecha_entrega = CURRENT_TIMESTAMP
       WHERE venta_id = $2
         AND turno_id = $3
         AND estado = 'PAGADA'
         AND estado_pedido = 'LISTO_PARA_ENTREGA'
         AND usuario_entrega_id IS NULL
       RETURNING
          venta_id,
          estado,
          estado_pedido,
          usuario_entrega_id,
          fecha_entrega`,
      [usuarioId, ventaId, turnoId]
    );

    if (actualizado.rowCount !== 1) {
      throw crearError(
        'No fue posible confirmar la entrega.',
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
  obtenerPedidosPendientesPago,
  registrarPagoPedido,
  obtenerPedidosListosEntrega,
  confirmarEntregaPedido
};
