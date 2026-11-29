
const pool = require('../../DB/db');
const {
  obtenerSucursalSeleccionada
} = require('../services/contextoService');

const obtenerPerfil = async (req, res) => {
  try {
    const sucursalSeleccionada = await obtenerSucursalSeleccionada(
      pool,
      req.usuario.id,
      req.usuario.sucursal_id
    );

    const resultado = await pool.query(
      `SELECT
         u.usuario_id,
         u.nombre,
         u.correo,
         r.nombre AS rol,
         so.sucursal_id AS sucursal_original_id,
         so.nombre AS sucursal_original
       FROM core.usuarios u
       JOIN core.roles r
         ON r.rol_id = u.rol_id
       JOIN core.sucursales so
         ON so.sucursal_id = u.sucursal_id
       WHERE u.usuario_id = $1
         AND u.activo = TRUE`,
      [req.usuario.id]
    );

    if (resultado.rowCount === 0) {
      return res.status(403).json({
        ok: false,
        mensaje: 'Usuario no disponible'
      });
    }

    const u = resultado.rows[0];

    return res.json({
      ok: true,
      usuario: {
        id: Number(u.usuario_id),
        nombre: u.nombre,
        correo: u.correo,
        rol: u.rol,
        sucursal: {
          id: Number(sucursalSeleccionada.sucursal_id),
          nombre: sucursalSeleccionada.nombre
        },
        sucursalOriginal: {
          id: Number(u.sucursal_original_id),
          nombre: u.sucursal_original
        }
      }
    });
  } catch (error) {
    console.error('Error al obtener el perfil:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al obtener el perfil'
    });
  }
};

// GET /api/perfil/turno-actual
// Consulta el turno según el rol y la sucursal seleccionada.
const obtenerTurnoActual = async (req, res) => {
  try {
    const sucursalSeleccionada = await obtenerSucursalSeleccionada(
      pool,
      req.usuario.id,
      req.usuario.sucursal_id
    );

    const resultado = await pool.query(
      `SELECT
         t.turno_id,
         t.tipo_turno
       FROM core.turnos_caja t
       JOIN core.cajas c
         ON c.caja_id = t.caja_id
       WHERE c.sucursal_id = $1
         AND c.activo = TRUE
         AND t.fecha_cierre IS NULL
         AND t.estado = 'ABIERTO'
         AND (
           $2 <> 'CAJERO'
           OR t.cajero_id = $3
         )
       ORDER BY t.fecha_apertura DESC
       LIMIT 1`,
      [
        sucursalSeleccionada.sucursal_id,
        req.usuario.rol,
        req.usuario.id
      ]
    );

    if (resultado.rowCount === 0) {
      return res.json({
        ok: true,
        abierto: false,
        turno_id: null
      });
    }

    return res.json({
      ok: true,
      abierto: true,
      turno_id: Number(resultado.rows[0].turno_id),
      tipo_turno: resultado.rows[0].tipo_turno
    });
  } catch (error) {
    console.error('Error al consultar el turno actual:', error);

    return res.status(error.status || 500).json({
      ok: false,
      mensaje: error.status
        ? error.message
        : 'Error al consultar el turno de caja'
    });
  }
};

module.exports = {
  obtenerPerfil,
  obtenerTurnoActual
};
