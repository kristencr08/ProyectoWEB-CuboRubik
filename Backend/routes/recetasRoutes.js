const express = require('express');
const router = express.Router();

const { verificarToken } = require('../middlewares/authMiddleware');
const { permitirRoles } = require('../middlewares/rolMiddleware');

const {
    obtenerRecetas,
    obtenerRecetaPorProducto,
    guardarReceta,
    cambiarEstado
} = require('../controllers/recetasController');

// El frontend (Recetas.jsx) solo muestra los botones de crear/editar/activar
// a ADMINISTRADOR y GERENTE. Este middleware tiene que coincidir con eso,
// si no, el admin ve el botón pero el backend le responde 403.
const gestionRecetas = permitirRoles('ADMINISTRADOR', 'GERENTE');

// GET /api/recetas  (cualquier usuario autenticado puede consultar)
router.get('/', verificarToken, obtenerRecetas);

// GET /api/recetas/:productoId
router.get('/:productoId', verificarToken, obtenerRecetaPorProducto);

// PUT /api/recetas/:productoId  (crear o reemplazar receta completa)
router.put('/:productoId', verificarToken, gestionRecetas, guardarReceta);

// PATCH /api/recetas/:productoId/estado
router.patch('/:productoId/estado', verificarToken, gestionRecetas, cambiarEstado);

module.exports = router;