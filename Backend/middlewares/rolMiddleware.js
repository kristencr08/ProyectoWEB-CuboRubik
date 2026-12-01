// AUTORIZACION POR ROL
// verificarToken (authMiddleware) solo comprueba que el JWT sea válido.
// Este middleware se ejecuta DESPUÉS y comprueba que el rol del usuario
// (req.usuario.rol = rol_id guardado en el token) esté permitido.
//
// Uso: router.post('/', verificarToken, permitirRoles('ADMINISTRADOR', 'GERENTE'), handler)

const pool = require('../../DB/db');

const permitirRoles = (...rolesPermitidos) => {
  return async (req, res, next) => {
    try {
      // Comprobar que el JWT tenga los datos necesarios.
      const usuarioId = req.usuario?.id;
      const rolId = req.usuario?.rol;
      if (!usuarioId || !rolId) {
        return res.status(401).json({
          ok: false,
          mensaje: 'El token no contiene la información del usuario.'
        });
      }

      // Normalizar los nombres de roles permitidos.
      const rolesNormalizados = rolesPermitidos.map(rol =>
        String(rol).trim().toUpperCase()
      );

      // Comprobar usuario, rol y estado en la base de datos.
      // También verificamos el token coincida con el usuario.
      const resultado = await pool.query(
        `SELECT
            u.usuario_id,
            u.rol_id,
            u.activo AS usuario_activo,
            r.nombre AS rol_nombre,
            r.activo AS rol_activo
         FROM core.usuarios u
         INNER JOIN core.roles r
            ON r.rol_id = u.rol_id
         WHERE u.usuario_id = $1
           AND u.rol_id = $2`,
        [usuarioId, rolId]
      );
      if (resultado.rowCount === 0) {
        return res.status(403).json({
          ok: false,
          mensaje: 'El usuario o el rol del token ya no son válidos.'
        });
      }

      const usuario = resultado.rows[0];
      // Verificar que la cuenta esté activa.
      if (!usuario.usuario_activo) {
        return res.status(403).json({
          ok: false,
          mensaje: 'El usuario se encuentra inactivo.'
        });
      }

      // Verificar que el rol esté activo.
      if (!usuario.rol_activo) {
        return res.status(403).json({
          ok: false,
          mensaje: 'El rol del usuario se encuentra inactivo.'
        });
      }
      // Normalizar el nombre recuperado de PostgreSQL.
      const rolNombre = String(usuario.rol_nombre)
        .trim()
        .toUpperCase();
      // Comprobar si el rol está autorizado para esta ruta.
      
      if (!rolesNormalizados.includes(rolNombre)) {
        return res.status(403).json({
          ok: false,
          mensaje: 'No tiene permisos para realizar esta acción.'
        });
      }
      // Guardar el nombre real del rol en el usuario autenticado.
      req.usuario.rolNombre = rolNombre;
      return next();

    } catch (error) {
      console.error('Error al validar el rol:', error);
      return res.status(500).json({
        ok: false,
        mensaje: 'Error al validar los permisos del usuario.'
      });
    }
  };
};

module.exports = { permitirRoles };