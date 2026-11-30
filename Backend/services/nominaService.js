
const pool = require('../../DB/db');
const bcrypt = require('bcryptjs');

// UTILIDADES GENERALES
const crearError = (mensaje, status = 400) => {
  const error = new Error(mensaje);
  error.status = status;
  return error;
};

const aCentavos = (cantidad) =>
  Math.round(Number(cantidad) * 100);

const desdeCentavos = (centavos) =>
  Number((centavos / 100).toFixed(2));

const redondear = (cantidad) =>
  Math.round((cantidad + Number.EPSILON) * 100) / 100;


// CALCULAR SALARIO PROPORCIONAL
const convertirFecha = (fecha) => {
  let texto;

  if (fecha instanceof Date) {
    if (Number.isNaN(fecha.getTime())) {
      throw crearError(
        'Existe una fecha inválida en el cálculo de nómina.'
      );
    }

    // PostgreSQL devuelve DATE como Date en la configuración actual de pg.
    // Usamos UTC para evitar cambios de día por la zona horaria.
    texto = fecha.toISOString().slice(0, 10);
  } else {
    texto = String(fecha ?? '').slice(0, 10);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    throw crearError(
      'Existe una fecha inválida en el cálculo de nómina.'
    );
  }

  const convertida = new Date(`${texto}T00:00:00.000Z`);

  if (
    Number.isNaN(convertida.getTime()) ||
    convertida.toISOString().slice(0, 10) !== texto
  ) {
    throw crearError(
      'Existe una fecha inválida en el cálculo de nómina.'
    );
  }

  return convertida;
};


const calcularSalarioQuincenal = ({
  salarioMensual,
  fechaContratacion,
  fechaInicio,
  fechaFin
}) => {
  const salario = Number(salarioMensual);

  if (!Number.isFinite(salario) || salario < 0) {
    throw crearError(
      'El salario mensual del empleado no es válido.'
    );
  }

  const contratacion = convertirFecha(fechaContratacion);
  const inicio = convertirFecha(fechaInicio);
  const fin = convertirFecha(fechaFin);

  if (inicio > fin) {
    throw crearError(
      'El período de la planilla tiene fechas inválidas.'
    );
  }

  // Si fue contratado después de finalizar la quincena.
  if (contratacion > fin) {
    return 0;
  }

  // Primer día que corresponde pagar al empleado.
  const inicioTrabajado = contratacion > inicio ? contratacion : inicio;
  const milisegundosPorDia = 24 * 60 * 60 * 1000;

  const diasPeriodo =
    Math.floor((fin - inicio) / milisegundosPorDia) + 1;

  const diasTrabajados =
    Math.floor((fin - inicioTrabajado) / milisegundosPorDia) + 1;

  if (diasPeriodo <= 0 || diasTrabajados <= 0) {
    throw crearError(
      'No fue posible determinar los días trabajados.'
    );
  }

  // El salario mensual se divide en dos quincenas y se prorratea
  // según los días trabajados dentro de la quincena.
  const salarioQuincenal = salario / 2;

  return redondear(
    salarioQuincenal * (diasTrabajados / diasPeriodo)
  );
};


// CALCULAR FECHA DE PAGO
const obtenerFechaPago = (fechaInicio, fechaFin) => {
  const inicio = new Date(`${fechaInicio}T00:00:00Z`);
  const fin = new Date(`${fechaFin}T00:00:00Z`);

  const diaInicio = inicio.getUTCDate();
  const diaFin = fin.getUTCDate();

  // Primera quincena: pago el día 16.
  if (
    diaInicio === 1 &&
    diaFin === 15 &&
    inicio.getUTCMonth() === fin.getUTCMonth() &&
    inicio.getUTCFullYear() === fin.getUTCFullYear()
  ) {
    const pago = new Date(inicio);
    pago.setUTCDate(16);

    return pago.toISOString().slice(0, 10);
  }

  // Segunda quincena: pago el primer día del mes siguiente.
  if (diaInicio === 16) {
    const ultimoDia = new Date(
      Date.UTC(
        inicio.getUTCFullYear(),
        inicio.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    if (diaFin === ultimoDia) {
      const pago = new Date(
        Date.UTC(
          inicio.getUTCFullYear(),
          inicio.getUTCMonth() + 1,
          1
        )
      );

      return pago.toISOString().slice(0, 10);
    }
  }

  throw crearError(
    'El período debe ser del día 1 al 15 o del 16 al último día del mes.'
  );
};


// CÁLCULOS LEGALES
const calcularISSS = (salarioQuincenal) => {
  // ISSS laboral: 3%.
  const base = Math.min(salarioQuincenal, 500);

  return desdeCentavos(
    Math.round(aCentavos(base) * 0.03)
  );
};


const calcularAFP = (salarioQuincenal) => {
  // Cotización laboral AFP: 7.25%.
  return desdeCentavos(
    Math.round(aCentavos(salarioQuincenal) * 0.0725)
  );
};


const calcularISRQuincenal = ({
  remuneracionGravada,
  isss,
  afp,
  salarioMensual
}) => {
  let baseGravada = redondear(
    remuneracionGravada - isss - afp
  );

  if (salarioMensual * 12 <= 9100) {
    baseGravada = Math.max(
      0,
      redondear(baseGravada - (1600 / 24))
    );
  }

  // Tabla de retención quincenal.
  if (baseGravada <= 275) {
    return 0;
  }

  if (baseGravada <= 447.62) {
    return redondear(
      8.83 + (baseGravada - 275) * 0.10
    );
  }

  if (baseGravada <= 1019.05) {
    return redondear(
      30 + (baseGravada - 447.62) * 0.20
    );
  }

  return redondear(
    144.28 + (baseGravada - 1019.05) * 0.30
  );
};


// CALCULAR NÓMINA DE UN EMPLEADO
const calcularNominaEmpleado = ({
  salarioMensual,
  salarioQuincenal,
  bonificaciones
}) => {
  salarioMensual = Number(salarioMensual);
  salarioQuincenal = Number(salarioQuincenal);
  bonificaciones = Number(bonificaciones);

  if (
    !Number.isFinite(salarioMensual) ||
    salarioMensual < 0 ||
    !Number.isFinite(salarioQuincenal) ||
    salarioQuincenal < 0 ||
    !Number.isFinite(bonificaciones) ||
    bonificaciones < 0
  ) {
    throw crearError(
      'Los valores para calcular la nómina no son válidos.'
    );
  }

  // El salario quincenal ya llega prorrateado
  // según los días efectivamente trabajados.
  const remuneracionGravada = redondear(
    salarioQuincenal + bonificaciones
  );

  const deduccionISSS = calcularISSS(remuneracionGravada);
  const deduccionAFP = calcularAFP(remuneracionGravada);

  const deduccionISR = calcularISRQuincenal({
    remuneracionGravada,
    isss: deduccionISSS,
    afp: deduccionAFP,
    salarioMensual
  });

  const deducciones = redondear(
    deduccionISSS + deduccionAFP + deduccionISR
  );

  const salarioNeto = redondear(
    salarioQuincenal + bonificaciones - deducciones
  );

  if (salarioNeto < 0) {
    throw crearError(
      'Las deducciones superan el salario del empleado.'
    );
  }

  return {
    salario_base: salarioQuincenal,
    bonificaciones,
    deduccion_isss: deduccionISSS,
    deduccion_afp: deduccionAFP,
    deduccion_isr: deduccionISR,
    deducciones,
    salario_neto: salarioNeto
  };
};


// 1. REGISTRAR EMPLEADO
const registrarEmpleado = async ({
  sucursalId,
  nombre,
  documento,
  telefono = null,
  correo,
  cargo,
  fechaContratacion,
  salarioBase,
  clave,
  rolNombre
}) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // -----------------------------------------------------
    // 1. VALIDAR QUE EL ROL EXISTA Y ESTÉ ACTIVO
    // -----------------------------------------------------
    const nombreRol = rolNombre.trim().toUpperCase();
    const rol = await client.query(
      `SELECT rol_id, nombre
       FROM core.roles
       WHERE UPPER(nombre) = $1
         AND activo = TRUE`,
      [nombreRol]
    );
    if (rol.rowCount === 0) {
      throw crearError(
        'El rol seleccionado no existe o está inactivo.',
        400
      );
    }

    // -----------------------------------------------------
    // 2. GENERAR HASH DE CONTRASEÑA
    // -----------------------------------------------------
    const passwordHash = await bcrypt.hash(clave, 12);

    // -----------------------------------------------------
    // 3. CREAR CUENTA DE USUARIO
    // -----------------------------------------------------
    const usuario = await client.query(
      `INSERT INTO core.usuarios (
          sucursal_id,
          rol_id,
          nombre,
          correo,
          password_hash
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING
          usuario_id,
          sucursal_id,
          rol_id,
          nombre,
          correo,
          activo`,
      [
        sucursalId,
        rol.rows[0].rol_id,
        nombre.trim(),
        correo.trim().toLowerCase(),
        passwordHash
      ]
    );
    const usuarioCreado = usuario.rows[0];

    // -----------------------------------------------------
    // 4. CREAR REGISTRO LABORAL
    // -----------------------------------------------------
    const empleado = await client.query(
      `INSERT INTO core.empleados (
          sucursal_id,
          usuario_id,
          nombre,
          documento,
          telefono,
          correo,
          cargo,
          fecha_contratacion,
          salario_base
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING
          empleado_id,
          sucursal_id,
          usuario_id,
          nombre,
          documento,
          telefono,
          correo,
          cargo,
          fecha_contratacion,
          salario_base,
          activo`,
      [
        sucursalId,
        usuarioCreado.usuario_id,
        nombre.trim(),
        documento.trim(),
        telefono ? telefono.trim() : null,
        correo.trim().toLowerCase(),
        cargo.trim(),
        fechaContratacion,
        salarioBase
      ]
    );

    // -----------------------------------------------------
    // 5. CONFIRMAR TRANSACCIÓN
    // -----------------------------------------------------
    await client.query('COMMIT');
    return {
      ...empleado.rows[0],
      rol: nombreRol
    };

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') {
      throw crearError(
        'El correo o documento ya está registrado. Verifique los datos.',
        409
      );
    }
    if (error.code === '23503') {
      throw crearError(
        'La sucursal, el usuario o el rol indicado no existe.',
        400
      );
    }
    throw error;
  } finally {
    client.release();
  }
};


// 2. CONSULTAR EMPLEADOS POR SUCURSAL
const obtenerEmpleados = async (sucursalId) => {
  const resultado = await pool.query(
    `SELECT
        empleado_id,
        sucursal_id,
        usuario_id,
        nombre,
        documento,
        telefono,
        correo,
        cargo,
        fecha_contratacion,
        salario_base,
        activo
     FROM core.empleados
     WHERE sucursal_id = $1
     ORDER BY nombre`,
    [sucursalId]
  );

  return resultado.rows;
};


const obtenerPlanillas = async (sucursalId) => {
  const resultado = await pool.query(
    `SELECT
        p.planilla_id,
        p.nombre,
        p.fecha_inicio,
        p.fecha_fin,
        p.fecha_pago,
        p.estado,
        p.sucursal_id,
        COUNT(d.detalle_planilla_id)::INTEGER AS cantidad_empleados
     FROM core.planillas p
     LEFT JOIN core.detalle_planillas d
       ON d.planilla_id = p.planilla_id
     WHERE p.sucursal_id = $1
     GROUP BY p.planilla_id
     ORDER BY p.fecha_inicio DESC, p.planilla_id DESC`,
    [sucursalId]
  );

  return resultado.rows;
};


// 3. CREAR PLANILLA
const crearPlanilla = async ({
  nombre,
  sucursalId,
  fechaInicio,
  fechaFin,
  observaciones = null
}) => {
  const fechaPago = obtenerFechaPago(
    fechaInicio,
    fechaFin
  );

  try {
    const resultado = await pool.query(
      `INSERT INTO core.planillas (
        nombre,
        sucursal_id,
        fecha_inicio,
        fecha_fin,
        fecha_pago,
        observaciones
      )
      VALUES ($1,$2,$3,$4,$5,$6)
      RETURNING *`,
      [
        nombre.trim(),
        sucursalId,
        fechaInicio,
        fechaFin,
        fechaPago,
        observaciones
      ]
    );
    return resultado.rows[0];
  
  } catch (error) {
    if (error.code === '23505') {
      throw crearError(
        'Ya existe una planilla para esa sucursal y período.',
        409
      );
    }
    if (error.code === '23503') {
      throw crearError(
        'La sucursal indicada no existe.',
        400
      );
    }
    throw error;
  }
};


// 4. GENERAR DETALLE DE PLANILLA
const generarDetallePlanilla = async ({
  planillaId,
  sucursalId,
  bonificacionesPorEmpleado = []
}) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const planillaResultado = await client.query(
      `SELECT *
       FROM core.planillas
       WHERE planilla_id = $1
         AND sucursal_id = $2
       FOR UPDATE`,
      [planillaId, sucursalId]
    );

    if (planillaResultado.rowCount === 0) {
      throw crearError(
        'La planilla no existe en la sucursal seleccionada.',
        404
      );
    }

    const planilla = planillaResultado.rows[0];

    if (planilla.estado !== 'PENDIENTE') {
      throw crearError(
        'Solo se puede generar el detalle de una planilla pendiente.',
        409
      );
    }

    const detalleExistente = await client.query(
      `SELECT 1
       FROM core.detalle_planillas
       WHERE planilla_id = $1
       LIMIT 1`,
      [planillaId]
    );

    if (detalleExistente.rowCount > 0) {
      throw crearError(
        'La planilla ya tiene empleados registrados.',
        409
      );
    }

    if (!Array.isArray(bonificacionesPorEmpleado)) {
      throw crearError(
        'Las bonificaciones deben enviarse como una lista.'
      );
    }

    // Obtener empleados activos de la sucursal.
    // También recuperamos su fecha de contratación
    // para calcular el salario proporcional.
    const empleadosResultado = await client.query(
      `SELECT
          empleado_id,
          nombre,
          salario_base,
          fecha_contratacion
       FROM core.empleados
       WHERE sucursal_id = $1
         AND activo = TRUE
         AND fecha_contratacion <= $2
       ORDER BY empleado_id
       FOR SHARE`,
      [planilla.sucursal_id, planilla.fecha_fin]
    );

    if (empleadosResultado.rowCount === 0) {
      throw crearError(
        'No hay empleados activos para generar esta planilla.',
        409
      );
    }

    // Validar bonificaciones.
    const bonificacionesMap = new Map();

    for (const item of bonificacionesPorEmpleado) {
      if (
        !item ||
        !Number.isSafeInteger(Number(item.empleadoId)) ||
        Number(item.empleadoId) <= 0 ||
        !Number.isFinite(item.bonificaciones) ||
        item.bonificaciones < 0
      ) {
        throw crearError(
          'Existe una bonificación con datos inválidos.'
        );
      }

      const id = String(item.empleadoId);

      if (bonificacionesMap.has(id)) {
        throw crearError(
          'No se puede repetir un empleado en las bonificaciones.'
        );
      }

      bonificacionesMap.set(
        id,
        redondear(item.bonificaciones)
      );
    }

    // Verificar que las bonificaciones correspondan
    // a empleados activos de esta sucursal.
    const idsEmpleados = new Set(
      empleadosResultado.rows.map(
        empleado => String(empleado.empleado_id)
      )
    );

    for (const id of bonificacionesMap.keys()) {
      if (!idsEmpleados.has(id)) {
        throw crearError(
          `El empleado ${id} no pertenece a esta planilla o no está activo.`
        );
      }
    }

    const detalles = [];

    for (const empleado of empleadosResultado.rows) {
      const bonificaciones =
        bonificacionesMap.get(
          String(empleado.empleado_id)
        ) || 0;

      // Calcular salario según los días trabajados.
      const salarioQuincenal = calcularSalarioQuincenal({
        salarioMensual: Number(empleado.salario_base),
        fechaContratacion: empleado.fecha_contratacion,
        fechaInicio: planilla.fecha_inicio,
        fechaFin: planilla.fecha_fin
      });

      const calculo = calcularNominaEmpleado({
        salarioMensual: Number(empleado.salario_base),
        salarioQuincenal,
        bonificaciones
      });

      // Guardar detalle del empleado.
      const resultado = await client.query(
        `INSERT INTO core.detalle_planillas (
          planilla_id,
          empleado_id,
          salario_base,
          bonificaciones,
          deducciones,
          salario_neto,
          deduccion_isss,
          deduccion_afp,
          deduccion_isr
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING *`,
        [
          planillaId,
          empleado.empleado_id,
          calculo.salario_base,
          calculo.bonificaciones,
          calculo.deducciones,
          calculo.salario_neto,
          calculo.deduccion_isss,
          calculo.deduccion_afp,
          calculo.deduccion_isr
        ]
      );

      detalles.push({
        empleado_id: empleado.empleado_id,
        nombre: empleado.nombre,
        ...resultado.rows[0]
      });
    }

    await client.query('COMMIT');

    return {
      planilla_id: planillaId,
      sucursal_id: planilla.sucursal_id,
      cantidad_empleados: detalles.length,
      detalles
    };

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;

  } finally {
    client.release();
  }
};


// 5. CONSULTAR PLANILLA Y DETALLE
const obtenerPlanilla = async (planillaId, sucursalId) => {
  const resultado = await pool.query(
    `SELECT
        p.*,
        s.nombre AS sucursal,
        COALESCE(
          json_agg(
            json_build_object(
              'detalle_planilla_id', d.detalle_planilla_id,
              'empleado_id', d.empleado_id,
              'empleado', e.nombre,
              'salario_base', d.salario_base,
              'bonificaciones', d.bonificaciones,
              'deduccion_isss', d.deduccion_isss,
              'deduccion_afp', d.deduccion_afp,
              'deduccion_isr', d.deduccion_isr,
              'deducciones', d.deducciones,
              'salario_neto', d.salario_neto
            )
          ) FILTER (WHERE d.detalle_planilla_id IS NOT NULL),
          '[]'::JSON
        ) AS detalles
     FROM core.planillas p
     JOIN core.sucursales s
       ON s.sucursal_id = p.sucursal_id
     LEFT JOIN core.detalle_planillas d
       ON d.planilla_id = p.planilla_id
     LEFT JOIN core.empleados e
       ON e.empleado_id = d.empleado_id
     WHERE p.planilla_id = $1
       AND p.sucursal_id = $2
     GROUP BY p.planilla_id, s.sucursal_id`,
    [planillaId, sucursalId]
  );

  if (resultado.rowCount === 0) {
    throw crearError(
      'La planilla no existe en la sucursal seleccionada.',
      404
    );
  }

  return resultado.rows[0];
};


// 6. PROCESAR PLANILLA
const procesarPlanilla = async (planillaId, sucursalId) => {
  const resultado = await pool.query(
    `UPDATE core.planillas
     SET estado = 'PROCESADA'
     WHERE planilla_id = $1
       AND sucursal_id = $2
       AND estado = 'PENDIENTE'
       AND EXISTS (
         SELECT 1
         FROM core.detalle_planillas d
         WHERE d.planilla_id = core.planillas.planilla_id
       )
     RETURNING *`,
    [planillaId, sucursalId]
  );

  if (resultado.rowCount === 0) {
    throw crearError(
      'No se pudo procesar la planilla. Verifique que exista en la sucursal seleccionada, esté pendiente y tenga empleados.',
      409
    );
  }

  return resultado.rows[0];
};


// 7. MARCAR PLANILLA COMO PAGADA
const marcarPlanillaPagada = async (planillaId, sucursalId) => {
  const resultado = await pool.query(
    `UPDATE core.planillas
     SET estado = 'PAGADA'
     WHERE planilla_id = $1
       AND sucursal_id = $2
       AND estado = 'PROCESADA'
     RETURNING *`,
    [planillaId, sucursalId]
  );

  if (resultado.rowCount === 0) {
    throw crearError(
      'No se pudo pagar la planilla. Verifique que pertenezca a la sucursal seleccionada y esté procesada.',
      409
    );
  }

  return resultado.rows[0];
};



const desactivarEmpleado = async ({
  empleadoId,
  administradorId,
  sucursalId,
  claveAdministrador
}) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Verificar al administrador autenticado.
    const adminResult = await client.query(
      `SELECT u.usuario_id, u.password_hash
       FROM core.usuarios u
       INNER JOIN core.roles r ON r.rol_id = u.rol_id
       WHERE u.usuario_id = $1
         AND u.activo = TRUE
         AND r.activo = TRUE
         AND UPPER(r.nombre) = 'ADMINISTRADOR'
       FOR UPDATE OF u`,
      [administradorId]
    );
    if (adminResult.rowCount === 0) {
      throw crearError('Administrador no autorizado.', 403);
    }

    // 2. Verificar la contraseña real.
    const claveValida = await bcrypt.compare(
      claveAdministrador,
      adminResult.rows[0].password_hash
    );
    if (!claveValida) {
      throw crearError('Contraseña incorrecta.', 403);
    }

    // 3. Buscar empleado de la sucursal actual.
    const empleadoResult = await client.query(
      `SELECT empleado_id, usuario_id, nombre, activo
       FROM core.empleados
       WHERE empleado_id = $1
         AND sucursal_id = $2
       FOR UPDATE`,
      [empleadoId, sucursalId]
    );
    if (empleadoResult.rowCount === 0) {
      throw crearError('Empleado no encontrado.', 404);
    }
    const empleado = empleadoResult.rows[0];
    if (!empleado.activo) {
      throw crearError('El empleado ya está inactivo.', 409);
    }
    if (
      empleado.usuario_id !== null &&
      String(empleado.usuario_id) === String(administradorId)
    ) {
      throw crearError(
        'No puedes desactivar tu propia cuenta.',
        403
      );
    }

    // 4. Si es administrador, proteger el último activo.
    if (empleado.usuario_id !== null) {
      const cuentaResult = await client.query(
        `SELECT u.usuario_id, r.nombre AS rol
         FROM core.usuarios u
         INNER JOIN core.roles r ON r.rol_id = u.rol_id
         WHERE u.usuario_id = $1
         FOR UPDATE OF u`,
        [empleado.usuario_id]
      );
      if (
        cuentaResult.rowCount > 0 &&
        cuentaResult.rows[0].rol.toUpperCase() === 'ADMINISTRADOR'
      ) {
        // Serializar desactivaciones de administradores.
        await client.query(
          'SELECT pg_advisory_xact_lock($1)',
          [847291]
        );
        const activos = await client.query(
          `SELECT COUNT(*)::int AS total
           FROM core.usuarios u
           INNER JOIN core.roles r ON r.rol_id = u.rol_id
           WHERE u.activo = TRUE
             AND r.activo = TRUE
             AND UPPER(r.nombre) = 'ADMINISTRADOR'`
        );
        if (activos.rows[0].total <= 1) {
          throw crearError(
            'No se puede desactivar al último administrador.',
            409
          );
        }
      }
    }

    // 5. Desactivar el registro laboral.
    await client.query(
      `UPDATE core.empleados
       SET activo = FALSE
       WHERE empleado_id = $1`,
      [empleadoId]
    );

    // 6. Desactivar la cuenta de acceso vinculada.
    if (empleado.usuario_id !== null) {
      await client.query(
        `UPDATE core.usuarios
         SET activo = FALSE
         WHERE usuario_id = $1`,
        [empleado.usuario_id]
      );
    }
    await client.query('COMMIT');
    console.info('Empleado desactivado', {
      empleadoId,
      administradorId,
      sucursalId
    });
    return {
      empleado_id: empleado.empleado_id,
      nombre: empleado.nombre,
      activo: false
    };

  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};



// EXPORTACIONES

module.exports = {
  registrarEmpleado,
  obtenerEmpleados,
  obtenerPlanillas,
  crearPlanilla,
  generarDetallePlanilla,
  obtenerPlanilla,
  procesarPlanilla,
  marcarPlanillaPagada,
  desactivarEmpleado
};