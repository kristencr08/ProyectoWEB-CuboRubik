const express = require('express');
const router = express.Router();

const {
  obtenerProductos,
  crearPedido
} = require('../controllers/posController');

const {
  verificarToken
} = require('../middlewares/authMiddleware');

const {
  permitirRoles
} = require('../middlewares/rolMiddleware');

const accesoPOS = permitirRoles('GERENTE', 'CAJERO');
router.get(
  '/productos',
  verificarToken,
  accesoPOS,
  obtenerProductos
);
router.post(
  '/pedido',
  verificarToken,
  accesoPOS,
  crearPedido
);

module.exports = router;