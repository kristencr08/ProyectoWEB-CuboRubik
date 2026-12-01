
import { useEffect, useState } from 'react'
import {
  Alert, Badge, Button, Card, CardBody, Col, Form, FormGroup, Input,
  Label, Row, Spinner, Table,
} from 'reactstrap'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { money } from '../utils/formato'

const ES_GESTION = ['ADMINISTRADOR', 'GERENTE']

export default function Caja() {

  const { user } = useAuth()

  const puedeGestionar = ES_GESTION.includes(String(user?.rol).toUpperCase())

  const [contexto, setContexto] = useState(null)
  const [turnoActual, setTurnoActual] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState(null)

  const [pendientesPago, setPendientesPago] = useState([])
  const [listosEntrega, setListosEntrega] = useState([])
  const [metodosPago, setMetodosPago] = useState({})

  const [apertura, setApertura] = useState({
    cajeroId: '',
    turno: 'MATUTINO',
    montoInicial: '100',
  })

  const [movimiento, setMovimiento] = useState({
    turnoId: '',
    tipo: 'INGRESO',
    monto: '',
    descripcion: '',
  })

  const [cierre, setCierre] = useState({
    turnoId: '',
    efectivoContado: '',
    tarjetaContada: '',
    bitcoinContado: '',
    chivoWalletContado: '',
  })

  const cargar = async () => {
    setCargando(true)
    setMensaje(null)

    const [contextoResult, turnoResult] = await Promise.allSettled([
      api.contextoCaja(),
      api.turnoActual(),
    ])

    const errores = []

    if (contextoResult.status === 'fulfilled') {
      const datos = contextoResult.value
      setContexto(datos)

      setApertura((prev) => {
        const cajeros = datos.cajeros || []

        if (!cajeros.length) {
          return { ...prev, cajeroId: '' }
        }

        const seleccionValida = cajeros.some(
          (c) => String(c.usuario_id) === String(prev.cajeroId)
        )

        return {
          ...prev,
          cajeroId: seleccionValida
            ? prev.cajeroId
            : String(cajeros[0].usuario_id),
        }
      })
    } else {
      setContexto(null)
      const error = contextoResult.reason
      errores.push(
        `Caja: ${error instanceof Error ? error.message : String(error)}`
      )
    }

    if (turnoResult.status === 'fulfilled') {
      const actual = turnoResult.value
      setTurnoActual(actual)

      if (actual?.turno_id) {
        setMovimiento((prev) => ({
          ...prev,
          turnoId: String(actual.turno_id),
        }))

        setCierre((prev) => ({
          ...prev,
          turnoId: String(actual.turno_id),
        }))
      } else {
        setMovimiento((prev) => ({ ...prev, turnoId: '' }))
        setCierre((prev) => ({ ...prev, turnoId: '' }))
      }
    } else {
      setTurnoActual(null)
      const error = turnoResult.reason
      errores.push(
        `Turno actual: ${error instanceof Error ? error.message : String(error)}`
      )
    }

    if (!puedeGestionar) {
      const [pagoResult, entregaResult] = await Promise.allSettled([
        api.pedidosPendientesPago(),
        api.pedidosListosEntrega(),
      ])

      if (pagoResult.status === 'fulfilled') {
        setPendientesPago(pagoResult.value.pedidos || [])
      } else {
        setPendientesPago([])
        const error = pagoResult.reason
        errores.push(
          `Pedidos pendientes de pago: ${error instanceof Error ? error.message : String(error)}`
        )
      }

      if (entregaResult.status === 'fulfilled') {
        setListosEntrega(entregaResult.value.pedidos || [])
      } else {
        setListosEntrega([])
        const error = entregaResult.reason
        errores.push(
          `Pedidos listos para entrega: ${error instanceof Error ? error.message : String(error)}`
        )
      }
    }

    if (errores.length) {
      setMensaje({ color: 'danger', texto: errores.join('. ') })
    }

    setCargando(false)
  }

  const cobrarPedido = (ventaId) => {
    const metodoPago = metodosPago[ventaId] || 'EFECTIVO'

    ejecutar(
      () => api.pagarPedido(ventaId, { metodoPago }),
      `Pedido #${ventaId} cobrado. El stock ya se descontó.`,
    )
  }

  const confirmarEntregaPedido = (ventaId) => {
    ejecutar(
      () => api.entregarPedido(ventaId),
      `Pedido #${ventaId} entregado.`,
    )
  }

  useEffect(() => {
    cargar()
  }, [])

  const ejecutar = async (accion, textoExito) => {
    setEnviando(true)
    setMensaje(null)

    try {
      await accion()
      setMensaje({ color: 'success', texto: textoExito })
      await cargar()
    } catch (error) {
      setMensaje({ color: 'danger', texto: error.message })
    } finally {
      setEnviando(false)
    }
  }

  const abrir = (e) => {
    e.preventDefault()

    ejecutar(
      () => api.abrirCaja({
        cajaId: Number(contexto.caja.caja_id),
        cajeroId: Number(apertura.cajeroId),
        turno: apertura.turno,
        montoInicial: Number(apertura.montoInicial),
      }),
      'Caja abierta y cajero asignado.',
    )
  }

  const registrarMovimiento = (e) => {
    e.preventDefault()

    ejecutar(
      () => api.movimientoCaja(Number(movimiento.turnoId), {
        tipo: movimiento.tipo,
        monto: Number(movimiento.monto),
        descripcion: movimiento.descripcion,
      }),
      'Movimiento de caja registrado.',
    )
  }

  const cerrarTurno = (e) => {
    e.preventDefault()

    ejecutar(
      () => api.solicitarCierreCaja(Number(cierre.turnoId), {
        efectivoContado: Number(cierre.efectivoContado),
        tarjetaContada: Number(cierre.tarjetaContada),
        bitcoinContado: Number(cierre.bitcoinContado),
        chivoWalletContado: Number(cierre.chivoWalletContado),
      }),
      'Turno cerrado correctamente. Se ha guardado el resumen de los cuatro métodos de pago.',
    )
  }

  if (cargando) {
    return <div className="text-center py-5"><Spinner /></div>
  }

  const abiertos = contexto?.turnos?.filter(
    (t) => t.estado === 'ABIERTO'
  ) || []

  const pendientes = contexto?.turnos?.filter(
    (t) => t.estado === 'PENDIENTE_CIERRE'
  ) || []

  const misTurnosAbiertos = abiertos.filter(
    (t) => String(t.cajero_id) === String(user?.id)
  )

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
        <h2 className="fw-bold mb-0">Caja y turnos</h2>

        <Button
          color="secondary"
          outline
          onClick={cargar}
          disabled={enviando}
        >
          <i className="bi bi-arrow-clockwise me-1" />
          Actualizar
        </Button>
      </div>

      {mensaje && (
        <Alert color={mensaje.color} toggle={() => setMensaje(null)}>
          {mensaje.texto}
        </Alert>
      )}

      <Row className="g-3 mb-3">
        <Col md={4}>
          <Card>
            <CardBody>
              <div className="text-muted small">Caja</div>
              <div className="fw-semibold">
                {contexto?.caja?.nombre || 'Sin caja registrada'}
              </div>
            </CardBody>
          </Card>
        </Col>

        <Col md={4}>
          <Card>
            <CardBody>
              <div className="text-muted small">Turnos abiertos</div>
              <div className="fs-4">{abiertos.length}</div>
            </CardBody>
          </Card>
        </Col>

        <Col md={4}>
          <Card>
            <CardBody>
              <div className="text-muted small">Pendientes de cierre anterior</div>
              <div className="fs-4 text-warning">{pendientes.length}</div>
            </CardBody>
          </Card>
        </Col>
      </Row>

      {puedeGestionar && (
        <Row className="g-3 mb-3">
          <Col lg={5}>
            <Card className="h-100">
              <CardBody>
                <h5>Abrir caja</h5>

                <Form onSubmit={abrir}>
                  <FormGroup>
                    <Label>Cajero asignado</Label>

                    <Input
                      type="select"
                      value={apertura.cajeroId}
                      onChange={(e) =>
                        setApertura({
                          ...apertura,
                          cajeroId: e.target.value,
                        })
                      }
                    >
                      <option value="">Seleccione un cajero</option>

                      {contexto?.cajeros?.map((c) => (
                        <option key={c.usuario_id} value={c.usuario_id}>
                          {c.nombre}
                        </option>
                      ))}
                    </Input>
                  </FormGroup>

                  <FormGroup>
                    <Label>Turno</Label>

                    <Input
                      type="select"
                      value={apertura.turno}
                      onChange={(e) =>
                        setApertura({
                          ...apertura,
                          turno: e.target.value,
                        })
                      }
                    >
                      <option value="MATUTINO">Matutino</option>
                      <option value="VESPERTINO">Vespertino</option>
                    </Input>
                  </FormGroup>

                  <FormGroup>
                    <Label>Monto inicial</Label>

                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={apertura.montoInicial}
                      onChange={(e) =>
                        setApertura({
                          ...apertura,
                          montoInicial: e.target.value,
                        })
                      }
                    />
                  </FormGroup>

                  <Button
                    color="primary"
                    type="submit"
                    disabled={
                      !contexto?.caja ||
                      !apertura.cajeroId ||
                      !contexto?.cajeros?.length ||
                      abiertos.length > 0 ||
                      enviando
                    }
                  >
                    Abrir turno
                  </Button>
                </Form>
              </CardBody>
            </Card>
          </Col>

          <Col lg={7}>
            <Card className="h-100">
              <CardBody>
                <h5>Solicitudes pendientes anteriores</h5>

                {pendientes.length === 0 ? (
                  <div className="text-muted">
                    No hay cierres pendientes.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <Table size="sm" className="align-middle">
                      <thead>
                        <tr>
                          <th>Cajero</th>
                          <th>Efectivo</th>
                          <th>Tarjeta</th>
                          <th />
                        </tr>
                      </thead>

                      <tbody>
                        {pendientes.map((t) => (
                          <tr key={t.turno_id}>
                            <td>{t.cajero || 'Sin asignar'}</td>
                            <td>{money(t.efectivo_contado)}</td>
                            <td>{money(t.tarjeta_contada)}</td>
                            <td className="text-end">
                              <Button
                                size="sm"
                                color="success"
                                disabled={enviando}
                                onClick={() =>
                                  ejecutar(
                                    () => api.autorizarCierreCaja(t.turno_id),
                                    'Cierre anterior autorizado y caja cerrada.',
                                  )
                                }
                              >
                                Autorizar
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                )}
              </CardBody>
            </Card>
          </Col>
        </Row>
      )}

      {!puedeGestionar && (
        <Row className="g-3 mb-3">
          <Col lg={6}>
            <Card className="h-100">
              <CardBody>
                <h5>Pedidos pendientes de pago</h5>

                {pendientesPago.length === 0 ? (
                  <div className="text-muted">
                    No tienes pedidos pendientes de pago.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <Table size="sm" className="align-middle">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Total</th>
                          <th>Método</th>
                          <th />
                        </tr>
                      </thead>

                      <tbody>
                        {pendientesPago.map((p) => (
                          <tr key={p.venta_id}>
                            <td>{p.venta_id}</td>
                            <td>{money(p.total)}</td>
                            <td>
                              <Input
                                type="select"
                                bsSize="sm"
                                value={metodosPago[p.venta_id] || 'EFECTIVO'}
                                onChange={(e) =>
                                  setMetodosPago({
                                    ...metodosPago,
                                    [p.venta_id]: e.target.value,
                                  })
                                }
                              >
                                <option value="EFECTIVO">Efectivo</option>
                                <option value="TARJETA">Tarjeta</option>
                                <option value="BITCOIN">Bitcoin</option>
                                <option value="CHIVO_WALLET">Chivo Wallet</option>
                              </Input>
                            </td>
                            <td className="text-end">
                              <Button
                                size="sm"
                                color="success"
                                disabled={enviando}
                                onClick={() => cobrarPedido(p.venta_id)}
                              >
                                Cobrar
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                )}
              </CardBody>
            </Card>
          </Col>

          <Col lg={6}>
            <Card className="h-100">
              <CardBody>
                <h5>Pedidos listos para entrega</h5>

                {listosEntrega.length === 0 ? (
                  <div className="text-muted">
                    No hay pedidos listos para entregar.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <Table size="sm" className="align-middle">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Total</th>
                          <th />
                        </tr>
                      </thead>

                      <tbody>
                        {listosEntrega.map((p) => (
                          <tr key={p.venta_id}>
                            <td>{p.venta_id}</td>
                            <td>{money(p.total)}</td>
                            <td className="text-end">
                              <Button
                                size="sm"
                                color="primary"
                                disabled={enviando}
                                onClick={() => confirmarEntregaPedido(p.venta_id)}
                              >
                                Confirmar entrega
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                )}
              </CardBody>
            </Card>
          </Col>
        </Row>
      )}

      {!puedeGestionar && (
        <Row className="g-3">
          <Col lg={6}>
            <Card>
              <CardBody>
                <h5>Registrar movimiento</h5>

                <Form onSubmit={registrarMovimiento}>
                  <FormGroup>
                    <Label>Mi turno abierto</Label>

                    <Input
                      type="select"
                      value={movimiento.turnoId}
                      onChange={(e) =>
                        setMovimiento({
                          ...movimiento,
                          turnoId: e.target.value,
                        })
                      }
                      required
                    >
                      {!misTurnosAbiertos.length && (
                        <option value="">
                          No tienes turnos abiertos asignados
                        </option>
                      )}

                      {misTurnosAbiertos.map((t) => (
                        <option key={t.turno_id} value={t.turno_id}>
                          {t.tipo_turno || 'Turno'} - #{t.turno_id}
                        </option>
                      ))}
                    </Input>
                  </FormGroup>

                  <Row>
                    <Col sm={5}>
                      <FormGroup>
                        <Label>Tipo</Label>

                        <Input
                          type="select"
                          value={movimiento.tipo}
                          onChange={(e) =>
                            setMovimiento({
                              ...movimiento,
                              tipo: e.target.value,
                            })
                          }
                        >
                          <option value="INGRESO">Ingreso</option>
                          <option value="EGRESO">Egreso</option>
                        </Input>
                      </FormGroup>
                    </Col>

                    <Col sm={7}>
                      <FormGroup>
                        <Label>Monto</Label>

                        <Input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={movimiento.monto}
                          onChange={(e) =>
                            setMovimiento({
                              ...movimiento,
                              monto: e.target.value,
                            })
                          }
                        />
                      </FormGroup>
                    </Col>
                  </Row>

                  <FormGroup>
                    <Label>Descripción</Label>

                    <Input
                      value={movimiento.descripcion}
                      onChange={(e) =>
                        setMovimiento({
                          ...movimiento,
                          descripcion: e.target.value,
                        })
                      }
                      minLength={3}
                      required
                    />
                  </FormGroup>

                  <Button
                    color="primary"
                    type="submit"
                    disabled={
                      !movimiento.turnoId ||
                      !misTurnosAbiertos.some(
                        (t) => String(t.turno_id) === String(movimiento.turnoId)
                      ) ||
                      !movimiento.monto ||
                      enviando
                    }
                  >
                    Registrar movimiento
                  </Button>
                </Form>
              </CardBody>
            </Card>
          </Col>

          <Col lg={6}>
            <Card>
              <CardBody>
                <h5>Cierre de turno</h5>

                <Alert color="info">
                  Registra el total contado de cada método de pago.
                  Al confirmar, el turno quedará cerrado y no podrás
                  registrar más ventas ni movimientos en él.
                </Alert>

                <Form onSubmit={cerrarTurno}>
                  <FormGroup>
                    <Label>Mi turno abierto</Label>

                    <Input
                      type="select"
                      value={cierre.turnoId}
                      onChange={(e) =>
                        setCierre({
                          ...cierre,
                          turnoId: e.target.value,
                        })
                      }
                      required
                    >
                      <option value="">Seleccione su turno</option>

                      {misTurnosAbiertos.map((t) => (
                        <option key={t.turno_id} value={t.turno_id}>
                          {t.tipo_turno || 'Turno'} - #{t.turno_id}
                        </option>
                      ))}
                    </Input>
                  </FormGroup>

                  {[
                    ['efectivoContado', 'Total en efectivo'],
                    ['tarjetaContada', 'Total en tarjeta'],
                    ['bitcoinContado', 'Total en Bitcoin'],
                    ['chivoWalletContado', 'Total en Chivo Wallet'],
                  ].map(([clave, etiqueta]) => (
                    <FormGroup key={clave}>
                      <Label>{etiqueta}</Label>

                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={cierre[clave]}
                        onChange={(e) =>
                          setCierre({
                            ...cierre,
                            [clave]: e.target.value,
                          })
                        }
                      />
                    </FormGroup>
                  ))}

                  <Button
                    color="danger"
                    type="submit"
                    disabled={
                      !cierre.turnoId ||
                      !misTurnosAbiertos.some(
                        (t) => String(t.turno_id) === String(cierre.turnoId)
                      ) ||
                      Object.entries(cierre)
                        .filter(([clave]) => clave !== 'turnoId')
                        .some(([, valor]) => valor === '') ||
                      enviando
                    }
                  >
                    {enviando ? 'Cerrando turno...' : 'Cerrar turno definitivamente'}
                  </Button>
                </Form>
              </CardBody>
            </Card>
          </Col>
        </Row>
      )}

      {turnoActual?.abierto && (
        <div className="mt-3 text-muted small">
          Tu turno actual: <Badge color="success">ABIERTO</Badge>{' '}
          #{turnoActual.turno_id}
        </div>
      )}
    </div>
  )
}
