
const { crearError } = require('../utils/errores');

// Obtiene la sucursal originalmente asignada al usuario.
// Se conserva para mantener compatibilidad con los módulos actuales.
const obtenerSucursalUsuario = async (db, usuarioId) => {
  const resultado = await db.query(
    `SELECT s.sucursal_id, s.nombre
     FROM core.usuarios u
     JOIN core.sucursales s
       ON s.sucursal_id = u.sucursal_id
     WHERE u.usuario_id = $1
       AND u.activo = TRUE
       AND s.activo = TRUE`,
    [usuarioId]
  );

  if (resultado.rowCount === 0) {
    throw crearError(403, 'Usuario o sucursal no disponible');
  }

  return resultado.rows[0];
};

// Valida la sucursal seleccionada para trabajar.
// No modifica ni exige cambiar la sucursal original del usuario.
const obtenerSucursalSeleccionada = async (db, usuarioId, sucursalId) => {
  const resultado = await db.query(
    `SELECT s.sucursal_id, s.nombre
     FROM core.usuarios u
     JOIN core.sucursales s
       ON s.sucursal_id = $2
     WHERE u.usuario_id = $1
       AND u.activo = TRUE
       AND s.activo = TRUE`,
    [usuarioId, sucursalId]
  );

  if (resultado.rowCount === 0) {
    throw crearError(403, 'Usuario o sucursal no disponible');
  }

  return resultado.rows[0];
};

module.exports = {
  obtenerSucursalUsuario,
  obtenerSucursalSeleccionada
};
