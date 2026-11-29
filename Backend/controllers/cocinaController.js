
const {
  obtenerPedidosCocina,
  iniciarPreparacion,
  marcarPedidoListo
} = require('../services/cocinaService');

// =========================================================
// 1. CONSULTAR PEDIDOS
// =========================================================
const listarPedidosCocina = async (req, res) => {
  try {
    const usuarioId = req.usuario.id;
    const sucursalId = req.usuario.sucursal_id;

    const pedidos = await obtenerPedidosCocina(
      usuarioId,
      sucursalId
    );

    return res.status(200).json({
      ok: true,
      cantidad: pedidos.length,
      pedidos
    });

  } catch (error) {
    console.error('Error al consultar pedidos de cocina:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al consultar los pedidos de cocina.'
    });
  }
};

// =========================================================
// 2. INICIAR PREPARACION
// =========================================================
const comenzarPreparacion = async (req, res) => {
  try {
    const ventaId = Number(req.params.ventaId);
    const usuarioId = req.usuario.id;
    const sucursalId = req.usuario.sucursal_id;

    if (!Number.isSafeInteger(ventaId) || ventaId <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Identificador de pedido inválido.'
      });
    }

    const resultado = await iniciarPreparacion(
      ventaId,
      usuarioId,
      sucursalId
    );

    return res.status(200).json({
      ok: true,
      mensaje: 'Preparación iniciada correctamente.',
      pedido: resultado
    });

  } catch (error) {
    console.error('Error al iniciar preparación:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al iniciar la preparación.'
    });
  }
};

// =========================================================
// 3. MARCAR PEDIDO LISTO
// =========================================================
const finalizarPreparacion = async (req, res) => {
  try {
    const ventaId = Number(req.params.ventaId);
    const usuarioId = req.usuario.id;
    const sucursalId = req.usuario.sucursal_id;

    if (!Number.isSafeInteger(ventaId) || ventaId <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Identificador de pedido inválido.'
      });
    }

    const resultado = await marcarPedidoListo(
      ventaId,
      usuarioId,
      sucursalId
    );

    return res.status(200).json({
      ok: true,
      mensaje: 'Pedido marcado como listo para entrega.',
      pedido: resultado
    });

  } catch (error) {
    console.error('Error al finalizar preparación:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al finalizar la preparación.'
    });
  }
};

// =========================================================
// EXPORTAR CONTROLADORES
// =========================================================
module.exports = {
  listarPedidosCocina,
  comenzarPreparacion,
  finalizarPreparacion
};
