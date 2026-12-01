
const pool = require('../../DB/db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const {
  obtenerSucursalSeleccionada
} = require('../services/contextoService');

const JWT_SECRET = process.env.JWT_SECRET || 'clave_secreta';

// 1. Login: genera un token provisional.
const login = async (req, res) => {
  const { usuario, clave } = req.body;

  try {
    const result = await pool.query(
      'SELECT * FROM core.usuarios WHERE correo = $1',
      [usuario]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        ok: false,
        mensaje: 'Usuario no encontrado'
      });
    }

    const usuarioDb = result.rows[0];
    if (!usuarioDb.activo) {
      return res.status(403).json({
        ok: false,
        mensaje: 'Esta cuenta se encuentra desactivada. Contacte al administrador.'
      });
    }

    const claveValida = await bcrypt.compare(
      clave,
      usuarioDb.password_hash
    );

    if (!claveValida) {
      return res.status(401).json({
        ok: false,
        mensaje: 'Credenciales invalidas'
      });
    }

    const token = jwt.sign(
      {
        id: usuarioDb.usuario_id,
        rol: usuarioDb.rol_id,
        tipo: 'seleccion_sucursal'
      },
      JWT_SECRET,
      { expiresIn: '10m' }
    );

    return res.json({
      ok: true,
      token,
      requiereSucursal: true,
      usuario: {
        id: usuarioDb.usuario_id,
        nombre: usuarioDb.nombre
      }
    });

  } catch (error) {
    console.error('Error en login:', error);

    return res.status(500).json({
      ok: false,
      mensaje: 'Error en el servidor'
    });
  }
};

// 2. Obtener sucursales disponibles.
const obtenerSucursales = async (req, res) => {
  try {
    const usuario = await pool.query(
      `SELECT usuario_id
       FROM core.usuarios
       WHERE usuario_id = $1
         AND activo = TRUE`,
      [req.usuario.id]
    );

    if (usuario.rowCount === 0) {
      return res.status(403).json({
        ok: false,
        mensaje: 'Usuario no disponible'
      });
    }

    const resultado = await pool.query(
      `SELECT sucursal_id, nombre
       FROM core.sucursales
       WHERE activo = TRUE
       ORDER BY sucursal_id`
    );

    return res.json({
      ok: true,
      sucursales: resultado.rows.map(sucursal => ({
        id: Number(sucursal.sucursal_id),
        nombre: sucursal.nombre
      }))
    });

  } catch (error) {
    console.error('Error al obtener sucursales:', error);

    return res.status(500).json({
      ok: false,
      mensaje: 'Error al obtener las sucursales'
    });
  }
};

// 3. Seleccionar sucursal y generar el token definitivo.
const seleccionarSucursal = async (req, res) => {
  const { sucursalId } = req.body;

  try {
    const idSucursal = Number(sucursalId);

    if (!Number.isInteger(idSucursal) || idSucursal <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Sucursal no válida'
      });
    }

    const sucursal = await obtenerSucursalSeleccionada(
      pool,
      req.usuario.id,
      idSucursal
    );

    const token = jwt.sign(
      {
        id: req.usuario.id,
        rol: req.usuario.rol,
        sucursal_id: Number(sucursal.sucursal_id),
        tipo: 'sesion'
      },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    return res.json({
      ok: true,
      token,
      sucursal: {
        id: Number(sucursal.sucursal_id),
        nombre: sucursal.nombre
      }
    });

  } catch (error) {
    console.error('Error al seleccionar sucursal:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al seleccionar la sucursal'
    });
  }
};

module.exports = {
  login,
  obtenerSucursales,
  seleccionarSucursal
};
