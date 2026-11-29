const {
  obtenerPedidosPendientesPago,
  registrarPagoPedido,
  obtenerPedidosListosEntrega,
  confirmarEntregaPedido
} = require('../services/pedidosCajaService');

// =========================================================
// 1. CONSULTAR PEDIDOS PENDIENTES DE PAGO
// =========================================================
const listarPedidosPendientesPago = async (req, res) => {
  try {
    const usuarioId = req.usuario.id;
    const pedidos = await obtenerPedidosPendientesPago(
      usuarioId
    );

    return res.status(200).json({
      ok: true,
      cantidad: pedidos.length,
      pedidos
    });

  } catch (error) {
    console.error(
      'Error al consultar pedidos pendientes de pago:',
      error
    );
    return res.status(500).json({
      ok: false,
      mensaje: 'Error al consultar los pedidos pendientes de pago.'
    });
  }
};


// =========================================================
// 2. REGISTRAR PAGO DE UN PEDIDO
// =========================================================
const pagarPedido = async (req, res) => {
  try {
    const usuarioId = req.usuario.id;
    const ventaId = Number(req.params.ventaId);
    const metodoPago = String(
      req.body.metodoPago || ''
    ).trim().toUpperCase();
    const referencia = req.body.referencia == null
      ? null
      : String(req.body.referencia).trim();

    // -----------------------------------------------------
    // VALIDAR IDENTIFICADOR
    // -----------------------------------------------------
    if (
      !Number.isSafeInteger(ventaId) ||
      ventaId <= 0
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Identificador de pedido inválido.'
      });
    }

    // -----------------------------------------------------
    // VALIDAR MÉTODO
    // -----------------------------------------------------
    const metodosPermitidos = [
      'EFECTIVO',
      'TARJETA',
      'BITCOIN',
      'CHIVO_WALLET'
    ];
    if (!metodosPermitidos.includes(metodoPago)) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Método de pago no válido.'
      });
    }

    // -----------------------------------------------------
    // VALIDAR REFERENCIA
    // -----------------------------------------------------
    if (
      referencia !== null &&
      referencia.length > 100
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: 'La referencia no puede superar 100 caracteres.'
      });
    }

    // -----------------------------------------------------
    // REGISTRAR PAGO
    // -----------------------------------------------------
    const resultado = await registrarPagoPedido({
      ventaId,
      usuarioId,
      metodoPago,
      referencia
    });
    return res.status(200).json({
      ok: true,
      mensaje: 'Pago registrado y pedido confirmado correctamente.',
      pago: resultado.pago,
      venta: resultado.venta,
      requiereCocina: resultado.requiereCocina,
      inventario: resultado.inventario
    });

  } catch (error) {
    console.error(
      'Error al registrar pago del pedido:',
      error
    );
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error interno al registrar el pago.'
    });
  }
};


// =========================================================
// 3. CONSULTAR PEDIDOS LISTOS PARA ENTREGA
// =========================================================
const listarPedidosListosEntrega = async (req, res) => {
  try {
    const usuarioId = req.usuario.id;
    const pedidos = await obtenerPedidosListosEntrega(
      usuarioId
    );
    return res.status(200).json({
      ok: true,
      cantidad: pedidos.length,
      pedidos
    });

  } catch (error) {
    console.error('Error al consultar pedidos listos:', error);
    return res.status(500).json({
      ok: false,
      mensaje: 'Error al consultar pedidos listos para entrega.'
    });
  }
};


// =========================================================
// 4. CONFIRMAR ENTREGA
// =========================================================
const entregarPedido = async (req, res) => {
  try {
    const ventaId = Number(req.params.ventaId);
    const usuarioId = req.usuario.id;
    if (
      !Number.isSafeInteger(ventaId) ||
      ventaId <= 0
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Identificador de pedido inválido.'
      });
    }
    const resultado = await confirmarEntregaPedido({
      ventaId,
      usuarioId
    });
    return res.status(200).json({
      ok: true,
      mensaje: 'Entrega confirmada correctamente.',
      pedido: resultado
    });

  } catch (error) {
    console.error('Error al confirmar entrega:', error);
    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error interno al confirmar la entrega.'
    });
  }
};




// =========================================================
// EXPORTAR CONTROLADORES
// =========================================================
module.exports = {
  listarPedidosPendientesPago,
  pagarPedido,
  listarPedidosListosEntrega,
  entregarPedido
};