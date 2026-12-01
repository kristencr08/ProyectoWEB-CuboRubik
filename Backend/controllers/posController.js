const pool = require('../../DB/db');
const {
  obtenerSucursalSeleccionada
} = require('../services/contextoService');


// =========================================================
// 1. OBTENER PRODUCTOS Y ESTADO DE EXISTENCIAS PARA EL POS
// =========================================================
const obtenerProductos = async (req, res) => {
  try {
    const sucursal = await obtenerSucursalSeleccionada(
      pool,
      req.usuario.id,
      Number(req.usuario.sucursal_id)
    );

    const sucursalId = Number(sucursal.sucursal_id);

    const result = await pool.query(
      `SELECT
          p.*,
          c.nombre AS categoria,

          CASE
            WHEN UPPER(p.tipo_producto) = 'DIRECTO'
              THEN FLOOR(COALESCE(ep.cantidad, 0))::INTEGER

            ELSE COALESCE((
              SELECT MIN(
                FLOOR(
                  COALESCE(ei.cantidad, 0) /
                  NULLIF(dr.cantidad / NULLIF(r.cantidad_producida, 0), 0)
                )
              )::INTEGER
              FROM core.recetas r
              JOIN core.detalle_recetas dr
                ON dr.receta_id = r.receta_id
              LEFT JOIN core.existencias_ingredientes ei
                ON ei.ingrediente_id = dr.ingrediente_id
               AND ei.sucursal_id = $1
              WHERE r.producto_id = p.producto_id
                AND r.activo = TRUE
            ), 0)
          END AS disponible,

          CASE
            WHEN UPPER(p.tipo_producto) = 'DIRECTO'
              THEN COALESCE(ep.stock_minimo, 0)
            ELSE COALESCE((
              SELECT MIN(ei.stock_minimo)
              FROM core.recetas r
              JOIN core.detalle_recetas dr
                ON dr.receta_id = r.receta_id
              JOIN core.existencias_ingredientes ei
                ON ei.ingrediente_id = dr.ingrediente_id
               AND ei.sucursal_id = $1
              WHERE r.producto_id = p.producto_id
                AND r.activo = TRUE
            ), 0)
          END AS stock_minimo,

          CASE
            WHEN UPPER(p.tipo_producto) = 'DIRECTO'
              THEN COALESCE(ep.cantidad, 0)
            ELSE COALESCE((
              SELECT MIN(
                FLOOR(
                  COALESCE(ei.cantidad, 0) /
                  NULLIF(dr.cantidad / NULLIF(r.cantidad_producida, 0), 0)
                )
              )
              FROM core.recetas r
              JOIN core.detalle_recetas dr
                ON dr.receta_id = r.receta_id
              LEFT JOIN core.existencias_ingredientes ei
                ON ei.ingrediente_id = dr.ingrediente_id
               AND ei.sucursal_id = $1
              WHERE r.producto_id = p.producto_id
                AND r.activo = TRUE
            ), 0)
          END AS stock_actual,

          CASE
            WHEN UPPER(p.tipo_producto) = 'DIRECTO'
              THEN
                CASE
                  WHEN COALESCE(ep.cantidad, 0) <= 0
                    THEN 'AGOTADO'
                  WHEN COALESCE(ep.stock_minimo, 0) > 0
                   AND ep.cantidad <= ep.stock_minimo
                    THEN 'STOCK_BAJO'
                  ELSE 'DISPONIBLE'
                END
            ELSE
              CASE
                WHEN COALESCE((
                  SELECT MIN(
                    FLOOR(
                      COALESCE(ei.cantidad, 0) /
                      NULLIF(dr.cantidad / NULLIF(r.cantidad_producida, 0), 0)
                    )
                  )
                  FROM core.recetas r
                  JOIN core.detalle_recetas dr
                    ON dr.receta_id = r.receta_id
                  LEFT JOIN core.existencias_ingredientes ei
                    ON ei.ingrediente_id = dr.ingrediente_id
                   AND ei.sucursal_id = $1
                  WHERE r.producto_id = p.producto_id
                    AND r.activo = TRUE
                ), 0) <= 0
                  THEN 'AGOTADO'
                WHEN EXISTS (
                  SELECT 1
                  FROM core.recetas r
                  JOIN core.detalle_recetas dr
                    ON dr.receta_id = r.receta_id
                  JOIN core.existencias_ingredientes ei
                    ON ei.ingrediente_id = dr.ingrediente_id
                   AND ei.sucursal_id = $1
                  WHERE r.producto_id = p.producto_id
                    AND r.activo = TRUE
                    AND ei.stock_minimo > 0
                    AND ei.cantidad <= ei.stock_minimo
                )
                  THEN 'STOCK_BAJO'
                ELSE 'DISPONIBLE'
              END
          END AS estado_stock

       FROM core.productos p

       LEFT JOIN core.categorias c
         ON p.categoria_id = c.categoria_id

       LEFT JOIN core.existencias_productos ep
         ON ep.producto_id = p.producto_id
        AND ep.sucursal_id = $1

       WHERE p.activo = TRUE
       ORDER BY p.nombre`,
      [sucursalId]
    );

    return res.status(200).json({
      ok: true,
      productos: result.rows
    });

  } catch (error) {
    console.error('Error al cargar productos:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al cargar los productos'
    });
  }
};



// =========================================================
// 2. CREAR PEDIDO SIN REGISTRAR EL PAGO
// =========================================================

const crearPedido = async (req, res) => {
  const {
    detalles,
    tipoDocumento = 'FACTURA',
    clienteId = null
  } = req.body || {};

  // -------------------------------------------------------
  // VALIDAR DETALLES
  // -------------------------------------------------------

  if (!Array.isArray(detalles) || detalles.length === 0) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El pedido debe contener productos'
    });
  }

  if (detalles.length > 100) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Demasiados productos en el pedido'
    });
  }

  // -------------------------------------------------------
  // VALIDAR DOCUMENTO
  // -------------------------------------------------------

  const tipo = String(tipoDocumento).trim().toUpperCase();

  const documento = tipo === 'FACTURA'
    ? 'CONSUMIDOR_FINAL'
    : tipo;

  if (!['CONSUMIDOR_FINAL', 'CCF'].includes(documento)) {
    return res.status(400).json({
      ok: false,
      mensaje: 'Tipo de documento no válido'
    });
  }

  // -------------------------------------------------------
  // VALIDAR CLIENTE
  // -------------------------------------------------------

  let clienteIdValidado = null;

  if (clienteId !== null && clienteId !== '') {
    const id = Number(clienteId);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Cliente inválido'
      });
    }

    clienteIdValidado = id;
  }

  if (documento === 'CCF' && clienteIdValidado === null) {
    return res.status(400).json({
      ok: false,
      mensaje: 'El CCF requiere un cliente registrado'
    });
  }

  // -------------------------------------------------------
  // AGRUPAR PRODUCTOS REPETIDOS
  // -------------------------------------------------------

  const cantidades = new Map();

  for (const item of detalles) {
    if (!item || typeof item !== 'object') {
      return res.status(400).json({
        ok: false,
        mensaje: 'Detalle de producto inválido'
      });
    }

    const productoId = Number(item.producto_id);
    const cantidad = Number(item.cantidad);

    if (
      !Number.isSafeInteger(productoId) ||
      productoId <= 0 ||
      !Number.isSafeInteger(cantidad) ||
      cantidad <= 0 ||
      cantidad > 1000
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Producto o cantidad inválidos'
      });
    }

    const acumulado =
      (cantidades.get(productoId) || 0) + cantidad;

    if (acumulado > 1000) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Cantidad máxima excedida'
      });
    }

    cantidades.set(productoId, acumulado);
  }

  // -------------------------------------------------------
  // INICIAR TRANSACCIÓN
  // -------------------------------------------------------

  let client;

  try {
    client = await pool.connect();

    await client.query('BEGIN');

    const usuarioId = req.usuario?.id;
    const sucursalToken = Number(req.usuario?.sucursal_id);

    if (!usuarioId) {
      throw Object.assign(
        new Error('Usuario no autenticado'),
        { status: 401 }
      );
    }

    if (
      !Number.isSafeInteger(sucursalToken) ||
      sucursalToken <= 0
    ) {
      throw Object.assign(
        new Error('La sucursal de la sesión no es válida'),
        { status: 403 }
      );
    }

    // -----------------------------------------------------
    // VALIDAR USUARIO Y ROL
    // -----------------------------------------------------

    const usuario = await client.query(
      `SELECT
          u.usuario_id,
          r.nombre AS rol
       FROM core.usuarios u
       INNER JOIN core.roles r
         ON r.rol_id = u.rol_id
       WHERE u.usuario_id = $1
         AND u.activo = TRUE
         AND r.activo = TRUE
       FOR SHARE OF u`,
      [usuarioId]
    );

    if (usuario.rowCount === 0) {
      throw Object.assign(
        new Error('Usuario no autorizado o inactivo'),
        { status: 403 }
      );
    }

    const rol = String(usuario.rows[0].rol)
      .trim()
      .toUpperCase();

    if (!['ADMINISTRADOR', 'GERENTE', 'CAJERO'].includes(rol)) {
      throw Object.assign(
        new Error('No tienes permisos para registrar pedidos'),
        { status: 403 }
      );
    }

    // -----------------------------------------------------
    // VALIDAR SUCURSAL SELECCIONADA EN EL TOKEN
    // -----------------------------------------------------

    const sucursalSeleccionada =
      await obtenerSucursalSeleccionada(
        client,
        usuarioId,
        sucursalToken
      );

    const sucursalId = Number(
      sucursalSeleccionada.sucursal_id
    );

    // -----------------------------------------------------
    // COMPROBAR TURNO DEL CAJERO AUTENTICADO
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
       WHERE c.sucursal_id = $1
         AND c.activo = TRUE
         AND t.cajero_id = $2
         AND t.estado = 'ABIERTO'
         AND t.fecha_cierre IS NULL
       ORDER BY t.fecha_apertura DESC
       LIMIT 1
       FOR UPDATE OF t`,
      [sucursalId, usuarioId]
    );

    if (turno.rowCount === 0) {
      throw Object.assign(
        new Error(
          'No tienes un turno de caja abierto asignado. Solicita la asignación de un turno.'
        ),
        { status: 409 }
      );
    }

    const turnoId = turno.rows[0].turno_id;

    // -----------------------------------------------------
    // OBTENER PRODUCTOS Y PRECIOS REALES
    // -----------------------------------------------------

    const productos = await client.query(
      `SELECT
          producto_id,
          nombre,
          tipo_producto,
          precio_venta
       FROM core.productos
       WHERE producto_id = ANY($1::BIGINT[])
         AND activo = TRUE
       ORDER BY producto_id`,
      [[...cantidades.keys()]]
    );

    if (productos.rowCount !== cantidades.size) {
      throw Object.assign(
        new Error('Hay productos inexistentes o inactivos'),
        { status: 400 }
      );
    }

    const lineas = productos.rows.map(producto => {
      const cantidad = cantidades.get(
        Number(producto.producto_id)
      );

      const tipoProducto = String(producto.tipo_producto)
        .trim()
        .toUpperCase();

      if (!['DIRECTO', 'ELABORADO'].includes(tipoProducto)) {
        throw Object.assign(
          new Error(
            `Tipo de producto no válido: ${producto.nombre}`
          ),
          { status: 400 }
        );
      }

      const centavos = Math.round(
        Number(producto.precio_venta) * 100
      );

      if (
        !Number.isSafeInteger(centavos) ||
        centavos <= 0
      ) {
        throw Object.assign(
          new Error(
            `Precio inválido para el producto ${producto.nombre}`
          ),
          { status: 400 }
        );
      }

      return {
        ...producto,
        tipo_producto: tipoProducto,
        cantidad,
        centavos
      };
    });

    // -----------------------------------------------------
    // CALCULAR SUBTOTAL E IVA
    // -----------------------------------------------------

    const subtotalCentavos = lineas.reduce(
      (total, producto) =>
        total + producto.centavos * producto.cantidad,
      0
    );

    if (
      !Number.isSafeInteger(subtotalCentavos) ||
      subtotalCentavos <= 0
    ) {
      throw Object.assign(
        new Error('Monto de venta inválido'),
        { status: 400 }
      );
    }

    const ivaCentavos = Math.round(
      subtotalCentavos * 0.13
    );

    const totalCentavos = subtotalCentavos + ivaCentavos;

    if (!Number.isSafeInteger(totalCentavos)) {
      throw Object.assign(
        new Error('Total de venta inválido'),
        { status: 400 }
      );
    }

    const subtotal = (subtotalCentavos / 100).toFixed(2);
    const iva = (ivaCentavos / 100).toFixed(2);
    const total = (totalCentavos / 100).toFixed(2);

    // -----------------------------------------------------
    // VALIDAR CLIENTE
    // -----------------------------------------------------

    let cliente = null;

    if (clienteIdValidado !== null) {
      const resultado = await client.query(
        `SELECT
            cliente_id,
            nombre,
            documento,
            telefono,
            correo
         FROM core.clientes
         WHERE cliente_id = $1
           AND activo = TRUE`,
        [clienteIdValidado]
      );

      if (resultado.rowCount === 0) {
        throw Object.assign(
          new Error('Cliente no encontrado o inactivo'),
          { status: 400 }
        );
      }

      cliente = resultado.rows[0];
    }

    // -----------------------------------------------------
    // BLOQUEAR SUCURSAL PARA GENERAR CORRELATIVO
    // -----------------------------------------------------

    await client.query(
      `SELECT sucursal_id
       FROM core.sucursales
       WHERE sucursal_id = $1
       FOR UPDATE`,
      [sucursalId]
    );

    // -----------------------------------------------------
    // REGISTRAR VENTA PENDIENTE
    // estado_pedido SÍ existe en core.ventas (migración 22,
    // DB/schema/22_integracion_pedidos_entregas.sql). Si tu
    // base da "column estado_pedido does not exist", es que
    // esa migración no se aplicó: corré ese archivo en pgAdmin.
    // -----------------------------------------------------

    const ventaResult = await client.query(
      `INSERT INTO core.ventas (
          turno_id,
          usuario_id,
          subtotal,
          porcentaje_iva,
          iva,
          total,
          estado,
          estado_pedido
       )
       VALUES (
          $1,
          $2,
          $3,
          13.00,
          $4,
          $5,
          'PENDIENTE',
          'PENDIENTE_PAGO'
       )
       RETURNING venta_id`,
      [
        turnoId,
        usuarioId,
        subtotal,
        iva,
        total
      ]
    );

    const ventaId = ventaResult.rows[0].venta_id;

    // -----------------------------------------------------
    // REGISTRAR DETALLES DE LA VENTA
    // -----------------------------------------------------

    for (const producto of lineas) {
      const subtotalLinea = (
        producto.centavos * producto.cantidad / 100
      ).toFixed(2);

      await client.query(
        `INSERT INTO core.detalle_ventas (
            venta_id,
            producto_id,
            cantidad,
            precio_unitario,
            subtotal_linea
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          ventaId,
          producto.producto_id,
          producto.cantidad,
          producto.precio_venta,
          subtotalLinea
        ]
      );
    }

    // -----------------------------------------------------
    // GENERAR CORRELATIVO DE FACTURA
    // -----------------------------------------------------

    const serie = documento === 'CCF'
      ? `CCF-${sucursalId}`
      : `CF-${sucursalId}`;

    const correlativoResult = await client.query(
      `SELECT COALESCE(MAX(numero), 0) + 1 AS siguiente
       FROM core.facturas
       WHERE sucursal_id = $1
         AND tipo_documento = $2
         AND serie = $3`,
      [
        sucursalId,
        documento,
        serie
      ]
    );

    const numero = correlativoResult.rows[0].siguiente;

    // -----------------------------------------------------
    // REGISTRAR FACTURA
    // -----------------------------------------------------

    const facturaResult = await client.query(
      `INSERT INTO core.facturas (
          venta_id,
          sucursal_id,
          cliente_id,
          tipo_documento,
          serie,
          numero,
          cliente_nombre,
          cliente_documento,
          cliente_telefono,
          cliente_correo,
          subtotal,
          porcentaje_iva,
          iva,
          total
       )
       VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, 13.00, $12, $13
       )
       RETURNING factura_id`,
      [
        ventaId,
        sucursalId,
        cliente ? cliente.cliente_id : null,
        documento,
        serie,
        numero,
        cliente ? cliente.nombre : 'Consumidor final',
        cliente ? cliente.documento : null,
        cliente ? cliente.telefono : null,
        cliente ? cliente.correo : null,
        subtotal,
        iva,
        total
      ]
    );

    // -----------------------------------------------------
    // CONFIRMAR TRANSACCIÓN
    // -----------------------------------------------------

    await client.query('COMMIT');

    return res.status(201).json({
      ok: true,
      mensaje: 'Pedido registrado. Pendiente de pago.',
      pedido_id: ventaId,
      venta_id: ventaId,
      turno_id: turnoId,
      estado_financiero: 'PENDIENTE',
      estado_pedido: 'PENDIENTE_PAGO',
      factura_id: facturaResult.rows[0].factura_id,

      productos: lineas.map(producto => ({
        producto_id: producto.producto_id,
        nombre: producto.nombre,
        tipo_producto: producto.tipo_producto,
        cantidad: producto.cantidad,
        precio_unitario: producto.precio_venta
      })),

      facturacion: {
        tipoDocumento: documento,
        serie,
        numero,
        subtotal,
        iva,
        total
      }
    });

  } catch (error) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }

    console.error('Error al crear pedido:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al procesar el pedido'
    });

  } finally {
    if (client) {
      client.release();
    }
  }
};


// =========================================================
// EXPORTAR CONTROLADORES
// =========================================================

module.exports = {
  obtenerProductos,
  crearPedido
};