
const express = require('express');
const router = express.Router();

const {
  login,
  obtenerSucursales,
  seleccionarSucursal
} = require('../controllers/authController');

const { verificarToken } = require('../middlewares/authMiddleware');

// Solo permite continuar con un token provisional de selección.
const exigirTokenProvisional = (req, res, next) => {
  if (req.usuario?.tipo !== 'seleccion_sucursal') {
    return res.status(403).json({
      ok: false,
      mensaje: 'Se requiere un proceso de selección de sucursal.'
    });
  }

  next();
};

// Login
router.post('/login', login);

// Consultar sucursales disponibles
router.get(
  '/sucursales',
  verificarToken,
  exigirTokenProvisional,
  obtenerSucursales
);

// Seleccionar sucursal
router.post(
  '/seleccionar-sucursal',
  verificarToken,
  exigirTokenProvisional,
  seleccionarSucursal
);

module.exports = router;
