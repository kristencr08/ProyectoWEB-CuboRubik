const express = require('express');
const router = express.Router();
const {
  listarPedidosCocina,
  comenzarPreparacion,
  finalizarPreparacion
} = require('../controllers/cocinaController');
const {
  verificarToken
} = require('../middlewares/authMiddleware');
const {
  permitirRoles
} = require('../middlewares/rolMiddleware');


// =========================================================
// CONSULTAR PEDIDOS DE COCINA
// =========================================================
router.get(
  '/pedidos',
  verificarToken,
  permitirRoles('COCINERO', 'GERENTE', 'ADMINISTRADOR'),
  listarPedidosCocina
);


// =========================================================
// INICIAR PREPARACION
// =========================================================
router.post(
  '/:ventaId/iniciar',
  verificarToken,
  permitirRoles('COCINERO', 'GERENTE', 'ADMINISTRADOR'),
  comenzarPreparacion
);


// =========================================================
// FINALIZAR PREPARACION
// =========================================================
router.post(
  '/:ventaId/listo',
  verificarToken,
  permitirRoles('COCINERO', 'GERENTE', 'ADMINISTRADOR'),
  finalizarPreparacion
);

module.exports = router;