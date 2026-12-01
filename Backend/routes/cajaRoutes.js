const express = require('express');
const router = express.Router();

// =========================================================
// CONTROLADORES DE CAJA
// =========================================================
const {
  obtenerContextoCaja,
  aperturaCaja,
  movimientoCaja,
  solicitudCierreCaja,
  autorizacionCierreCaja
} = require('../controllers/cajaController');
const {
  listarPedidosPendientesPago,
  pagarPedido,
  listarPedidosListosEntrega,
  entregarPedido
} = require('../controllers/pedidosCajaController');

// =========================================================
// MIDDLEWARES
// =========================================================
const {
  verificarToken
} = require('../middlewares/authMiddleware');
const {
  permitirRoles
} = require('../middlewares/rolMiddleware');

// =========================================================
// CONTEXTO DE CAJA
// =========================================================
router.get(
  '/contexto',
  verificarToken,
  permitirRoles('ADMINISTRADOR', 'GERENTE', 'CAJERO'),
  obtenerContextoCaja
);

// =========================================================
// PAGOS DE PEDIDOS
// =========================================================
// Consultar pedidos pendientes de pago del cajero asignado.
router.get(
  '/pedidos-pendientes',
  verificarToken,
  permitirRoles('CAJERO'),
  listarPedidosPendientesPago
);

// Registrar el pago de un pedido.
router.post(
  '/:ventaId/pagar',
  verificarToken,
  permitirRoles('CAJERO'),
  pagarPedido
);

// =========================================================
// PEDIDOS LISTOS PARA ENTREGA
// =========================================================
router.get(
  '/pedidos-listos-entrega',
  verificarToken,
  permitirRoles('CAJERO'),
  listarPedidosListosEntrega
);

// =========================================================
// CONFIRMAR ENTREGA DE PEDIDO
// =========================================================
router.post(
  '/:ventaId/entregar',
  verificarToken,
  permitirRoles('CAJERO'),
  entregarPedido
);

// =========================================================
// APERTURA DE CAJA
// =========================================================
router.post(
  '/abrir',
  verificarToken,
  aperturaCaja
);

// =========================================================
// MOVIMIENTOS DE CAJA
// =========================================================
router.post(
  '/:turnoId/movimientos',
  verificarToken,
  movimientoCaja
);

// =========================================================
// SOLICITUD DE CIERRE
// =========================================================
router.post(
  '/:turnoId/solicitar-cierre',
  verificarToken,
  solicitudCierreCaja
);

// =========================================================
// AUTORIZACIÓN DE CIERRE
// =========================================================
router.post(
  '/:turnoId/autorizar-cierre',
  verificarToken,
  autorizacionCierreCaja
);

// =========================================================
// EXPORTAR RUTAS
// =========================================================
module.exports = router;