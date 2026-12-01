
const pool = require('../../DB/db');
const {
  obtenerSucursalSeleccionada
} = require('../services/contextoService');

const TIPOS = {
  FACTURA: 'CONSUMIDOR_FINAL',
  CONSUMIDOR_FINAL: 'CONSUMIDOR_FINAL',
  CCF: 'CCF'
};

// =========================================================
// OBTENER CONTEXTO DEL USUARIO Y SUCURSAL SELECCIONADA
// =========================================================
const obtenerContexto = async (usuarioId, sucursalId) => {
  const sucursal = await obtenerSucursalSeleccionada(
    pool,
    usuarioId,
    sucursalId
  );

  const resultado = await pool.query(
    `SELECT r.nombre AS rol
     FROM core.usuarios u
     JOIN core.roles r
       ON r.rol_id = u.rol_id
     WHERE u.usuario_id = $1
       AND u.activo = TRUE`,
    [usuarioId]
  );

  if (resultado.rowCount === 0) {
    return null;
  }

  return {
    sucursal_id: sucursal.sucursal_id,
    sucursal: sucursal.nombre,
    rol: resultado.rows[0].rol
  };
};

// GET /api/facturas
const listarFacturas = async (req, res) => {
  try {
    const ctx = await obtenerContexto(
      req.usuario.id,
      req.usuario.sucursal_id
    );

    if (!ctx) {
      return res.status(403).json({
        ok: false,
        mensaje: 'Usuario no disponible'
      });
    }

    // Todos los roles quedan limitados a la sucursal
    // seleccionada en el token.
    const where = ['f.sucursal_id = $1'];
    const params = [ctx.sucursal_id];

    if (req.query.tipo) {
      const tipo = TIPOS[
        String(req.query.tipo).toUpperCase()
      ];

      if (!tipo) {
        return res.status(400).json({
          ok: false,
          mensaje: 'Tipo de documento no válido'
        });
      }

      params.push(tipo);
      where.push(`f.tipo_documento = $${params.length}`);
    }

    const resultado = await pool.query(
      `SELECT
          f.factura_id,
          f.tipo_documento,
          f.serie,
          f.numero,
          f.fecha_emision,
          f.cliente_nombre,
          f.cliente_documento,
          f.subtotal,
          f.iva,
          f.total,
          f.estado,
          s.nombre AS sucursal
       FROM core.facturas f
       JOIN core.sucursales s
         ON s.sucursal_id = f.sucursal_id
       WHERE ${where.join(' AND ')}
       ORDER BY f.fecha_emision DESC, f.factura_id DESC
       LIMIT 200`,
      params
    );

    return res.json({
      ok: true,
      facturas: resultado.rows
    });

  } catch (error) {
    console.error('Error al listar facturas:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al cargar las facturas'
    });
  }
};

// GET /api/facturas/:id
// Encabezado + productos + pagos
const obtenerFactura = async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Factura inválida'
    });
  }

  try {
    const ctx = await obtenerContexto(
      req.usuario.id,
      req.usuario.sucursal_id
    );

    if (!ctx) {
      return res.status(403).json({
        ok: false,
        mensaje: 'Usuario no disponible'
      });
    }

    // La factura siempre debe pertenecer a la
    // sucursal seleccionada, sin excepciones por rol.
    const cabecera = await pool.query(
      `SELECT
          f.factura_id,
          f.venta_id,
          f.tipo_documento,
          f.serie,
          f.numero,
          f.fecha_emision,
          f.cliente_nombre,
          f.cliente_documento,
          f.cliente_telefono,
          f.cliente_correo,
          f.subtotal,
          f.porcentaje_iva,
          f.iva,
          f.total,
          f.estado,
          s.nombre AS sucursal
       FROM core.facturas f
       JOIN core.sucursales s
         ON s.sucursal_id = f.sucursal_id
       WHERE f.factura_id = $1
         AND f.sucursal_id = $2`,
      [id, ctx.sucursal_id]
    );

    if (cabecera.rowCount === 0) {
      return res.status(404).json({
        ok: false,
        mensaje: 'Factura no encontrada'
      });
    }

    const factura = cabecera.rows[0];

    // -----------------------------------------------------
    // DETALLES DE LA VENTA
    // -----------------------------------------------------
    const detalles = await pool.query(
      `SELECT
          p.nombre AS producto,
          d.cantidad,
          d.precio_unitario,
          d.subtotal_linea
       FROM core.detalle_ventas d
       JOIN core.productos p
         ON p.producto_id = d.producto_id
       JOIN core.ventas v
         ON v.venta_id = d.venta_id
       JOIN core.turnos_caja t
         ON t.turno_id = v.turno_id
       JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE d.venta_id = $1
         AND c.sucursal_id = $2
       ORDER BY d.detalle_venta_id`,
      [factura.venta_id, ctx.sucursal_id]
    );

    // -----------------------------------------------------
    // PAGOS DE LA VENTA
    // -----------------------------------------------------
    const pagos = await pool.query(
      `SELECT
          m.nombre AS metodo,
          pg.monto
       FROM core.pagos pg
       JOIN core.metodos_pago m
         ON m.metodo_pago_id = pg.metodo_pago_id
       JOIN core.ventas v
         ON v.venta_id = pg.venta_id
       JOIN core.turnos_caja t
         ON t.turno_id = v.turno_id
       JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE pg.venta_id = $1
         AND c.sucursal_id = $2`,
      [factura.venta_id, ctx.sucursal_id]
    );

    return res.json({
      ok: true,
      factura,
      detalles: detalles.rows,
      pagos: pagos.rows
    });

  } catch (error) {
    console.error('Error al obtener la factura:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al cargar la factura'
    });
  }
};

module.exports = {
  listarFacturas,
  obtenerFactura
};
