
const nominaService = require('../services/nominaService');
const pool = require('../../DB/db');
const { obtenerSucursalSeleccionada } = require('../services/contextoService');
const {
    validarEmpleado,
    validarPlanilla,
    esIdValido
} = require('../validators/nominaValidation');

// MANEJO CENTRALIZADO DE ERRORES
const manejarError = (res, error) => {
    console.error('ERROR COMPLETO DE NÓMINA:', {
        message: error.message,
        code: error.code,
        detail: error.detail,
        schema: error.schema,
        table: error.table,
        column: error.column,
        constraint: error.constraint,
        where: error.where
    });

    if (error.status) {
        return res.status(error.status).json({
            ok: false,
            mensaje: error.message
        });
    }

    if (error.code === '23505') {
        return res.status(409).json({
            ok: false,
            mensaje: 'El registro ya existe o está duplicado.'
        });
    }

    if (error.code === '23503') {
        return res.status(400).json({
            ok: false,
            mensaje: 'La sucursal, empleado o planilla indicada no existe.'
        });
    }

    if (error.code === '23514' || error.code === '23502') {
        return res.status(400).json({
            ok: false,
            mensaje: 'Los datos no cumplen las reglas de nómina.'
        });
    }

    return res.status(500).json({
        ok: false,
        mensaje: 'Ocurrió un error interno al procesar la operación.'
    });
};

// Obtener y validar la sucursal del token.
const obtenerContextoSucursal = async (req) => {
    return obtenerSucursalSeleccionada(
        pool,
        req.usuario.id,
        req.usuario.sucursal_id
    );
};

// 1. REGISTRAR EMPLEADO
const registrarEmpleado = async (req, res) => {
    try {
        const sucursal = await obtenerContextoSucursal(req);
        // La sucursal siempre procede del token.
        // No se acepta una sucursal arbitraria del frontend.
        const datos = {
            ...req.body,
            sucursalId: sucursal.sucursal_id
        };
        const validacion = validarEmpleado(datos);
        if (!validacion.valido) {
            return res.status(400).json({
                ok: false,
                errores: validacion.errores
            });
        }

        const empleado = await nominaService.registrarEmpleado({
            ...datos,
            sucursalId: sucursal.sucursal_id
        });
        return res.status(201).json({
            ok: true,
            mensaje: 'Empleado y cuenta de usuario registrados correctamente.',
            empleado
        });
    } catch (error) {
        return manejarError(res, error);
    }
};

// 2. OBTENER EMPLEADOS DE LA SUCURSAL SELECCIONADA
const obtenerEmpleados = async (req, res) => {
    try {
        const { sucursalId } = req.params;

        if (!esIdValido(sucursalId)) {
            return res.status(400).json({
                ok: false,
                mensaje: 'El identificador de la sucursal no es válido.'
            });
        }

        const sucursal = await obtenerContextoSucursal(req);

        if (Number(sucursalId) !== Number(sucursal.sucursal_id)) {
            return res.status(403).json({
                ok: false,
                mensaje: 'No puedes consultar empleados de otra sucursal.'
            });
        }

        const empleados = await nominaService.obtenerEmpleados(
            sucursal.sucursal_id
        );

        return res.status(200).json({
            ok: true,
            total: empleados.length,
            empleados
        });

    } catch (error) {
        return manejarError(res, error);
    }
};

// 3. OBTENER PLANILLAS
const obtenerPlanillas = async (req, res) => {
    try {
        const { sucursalId } = req.params;

        if (!esIdValido(sucursalId)) {
            return res.status(400).json({
                ok: false,
                mensaje: 'El identificador de la sucursal no es válido.'
            });
        }

        const sucursal = await obtenerContextoSucursal(req);

        if (Number(sucursalId) !== Number(sucursal.sucursal_id)) {
            return res.status(403).json({
                ok: false,
                mensaje: 'No puedes consultar planillas de otra sucursal.'
            });
        }

        const planillas = await nominaService.obtenerPlanillas(
            sucursal.sucursal_id
        );

        return res.status(200).json({
            ok: true,
            total: planillas.length,
            planillas
        });

    } catch (error) {
        return manejarError(res, error);
    }
};

// 4. CREAR PLANILLA QUINCENAL
const crearPlanilla = async (req, res) => {
    try {
        const sucursal = await obtenerContextoSucursal(req);

        // Se ignora la sucursal enviada por el cliente.
        const datos = {
            ...req.body,
            sucursalId: sucursal.sucursal_id
        };

        const validacion = validarPlanilla(datos);

        if (!validacion.valido) {
            return res.status(400).json({
                ok: false,
                errores: validacion.errores
            });
        }

        const planilla = await nominaService.crearPlanilla({
            ...datos,
            sucursalId: sucursal.sucursal_id
        });

        return res.status(201).json({
            ok: true,
            mensaje: 'Planilla creada correctamente.',
            planilla
        });

    } catch (error) {
        return manejarError(res, error);
    }
};

// 5. GENERAR DETALLE DE PLANILLA
const generarDetallePlanilla = async (req, res) => {
    try {
        const { planillaId } = req.params;
        const {
            bonificacionesPorEmpleado = []
        } = req.body || {};

        if (!esIdValido(planillaId)) {
            return res.status(400).json({
                ok: false,
                mensaje: 'El identificador de la planilla no es válido.'
            });
        }

        if (!Array.isArray(bonificacionesPorEmpleado)) {
            return res.status(400).json({
                ok: false,
                mensaje: 'Las bonificaciones deben enviarse como una lista.'
            });
        }

        const sucursal = await obtenerContextoSucursal(req);

        const detalles = await nominaService.generarDetallePlanilla({
            planillaId,
            sucursalId: sucursal.sucursal_id,
            bonificacionesPorEmpleado
        });

        return res.status(200).json({
            ok: true,
            mensaje: 'Detalle de planilla generado correctamente.',
            detalles
        });

    } catch (error) {
        return manejarError(res, error);
    }
};

// 6. CONSULTAR PLANILLA
const obtenerPlanilla = async (req, res) => {
    try {
        const { planillaId } = req.params;

        if (!esIdValido(planillaId)) {
            return res.status(400).json({
                ok: false,
                mensaje: 'El identificador de la planilla no es válido.'
            });
        }

        const sucursal = await obtenerContextoSucursal(req);

        const planilla = await nominaService.obtenerPlanilla(
            planillaId,
            sucursal.sucursal_id
        );

        return res.status(200).json({
            ok: true,
            planilla
        });

    } catch (error) {
        return manejarError(res, error);
    }
};

// 7. PROCESAR PLANILLA
const procesarPlanilla = async (req, res) => {
    try {
        const { planillaId } = req.params;

        if (!esIdValido(planillaId)) {
            return res.status(400).json({
                ok: false,
                mensaje: 'El identificador de la planilla no es válido.'
            });
        }

        const sucursal = await obtenerContextoSucursal(req);

        const resultado = await nominaService.procesarPlanilla(
            planillaId,
            sucursal.sucursal_id
        );

        return res.status(200).json({
            ok: true,
            mensaje: 'Planilla procesada correctamente.',
            resultado
        });

    } catch (error) {
        return manejarError(res, error);
    }
};

// 8. MARCAR PLANILLA COMO PAGADA
const marcarPlanillaPagada = async (req, res) => {
    try {
        const { planillaId } = req.params;

        if (!esIdValido(planillaId)) {
            return res.status(400).json({
                ok: false,
                mensaje: 'El identificador de la planilla no es válido.'
            });
        }

        const sucursal = await obtenerContextoSucursal(req);

        const resultado = await nominaService.marcarPlanillaPagada(
            planillaId,
            sucursal.sucursal_id
        );

        return res.status(200).json({
            ok: true,
            mensaje: 'Planilla marcada como pagada correctamente.',
            resultado
        });

    } catch (error) {
        return manejarError(res, error);
    }
};



const desactivarEmpleado = async (req, res) => {
  try {
    const empleadoId = Number(req.params.empleadoId);
    const { claveAdministrador } = req.body || {};
    if (!Number.isSafeInteger(empleadoId) || empleadoId <= 0) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Identificador de empleado no válido.'
      });
    }
    if (
      typeof claveAdministrador !== 'string' ||
      !claveAdministrador.trim()
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Debes introducir tu contraseña.'
      });
    }
    const sucursal = await obtenerContextoSucursal(req);
    const empleado = await nominaService.desactivarEmpleado({
      empleadoId,
      administradorId: req.usuario.id,
      sucursalId: sucursal.sucursal_id,
      claveAdministrador
    });
    return res.status(200).json({
      ok: true,
      mensaje: 'Empleado desactivado correctamente.',
      empleado
    });

  } catch (error) {
    return manejarError(res, error);
  }
};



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
