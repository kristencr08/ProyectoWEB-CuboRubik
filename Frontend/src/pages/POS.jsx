
import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Badge, Button, ButtonGroup, Card, CardBody, Col, Form,
  FormGroup, Input, Label, Modal, ModalBody, ModalFooter,
  ModalHeader, Row, Spinner, Table,
} from 'reactstrap'

import { api } from '../api/client'
import { money, nombreDocumento } from '../utils/formato'
import {
  soloDocumento,
  soloTelefono,
  validarCliente,
} from '../utils/validaciones'
import { imagenDeProducto } from '../utils/imagenesProductos'
import { useEstadoPersistente } from '../utils/useEstadoPersistente'

const IVA = 0.13
const CLIENTE_VACIO = {
  nombre: '',
  documento: '',
  telefono: '',
  correo: '',
}

export default function POS() {
  const [productos, setProductos] = useState([])
  const [clientes, setClientes] = useState([])
  const [turno, setTurno] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [actualizandoStock, setActualizandoStock] = useState(false)

  const [categoria, setCategoria] = useState('Todos')
  const [busqueda, setBusqueda] = useState('')
  const [carrito, setCarrito] = useEstadoPersistente('pos_carrito', [])

  const [tipoDocumento, setTipoDocumento] = useEstadoPersistente(
    'pos_tipoDoc',
    'FACTURA'
  )

  const [clienteId, setClienteId] = useEstadoPersistente(
    'pos_clienteId',
    ''
  )

  const [metodoPago, setMetodoPago] = useEstadoPersistente(
    'pos_metodoPago',
    'EFECTIVO'
  )

  const [mensaje, setMensaje] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [comprobante, setComprobante] = useState(null)

  const [modalCliente, setModalCliente] = useState(false)
  const [nuevoCliente, setNuevoCliente] = useState(CLIENTE_VACIO)
  const [errorCliente, setErrorCliente] = useState('')
  const [guardandoCliente, setGuardandoCliente] = useState(false)

  // =====================================================
  // CARGAR INFORMACIÓN DEL POS
  // =====================================================

  const cargarCatalogo = async () => {
    const [productosResult, clientesResult, turnoResult] =
      await Promise.all([
        api.productos(),
        api.clientes(),
        api.turnoActual(),
      ])

    setProductos(productosResult.productos || [])
    setClientes(clientesResult.clientes || [])
    setTurno(turnoResult)
  }

  useEffect(() => {
    let activo = true

    const cargar = async () => {
      try {
        const [p, c, t] = await Promise.all([
          api.productos(),
          api.clientes(),
          api.turnoActual(),
        ])

        if (!activo) return

        setProductos(p.productos || [])
        setClientes(c.clientes || [])
        setTurno(t)

      } catch (err) {
        if (activo) {
          setMensaje({
            color: 'danger',
            texto: err.message,
          })
        }
      } finally {
        if (activo) setCargando(false)
      }
    }

    cargar()

    return () => {
      activo = false
    }
  }, [])

  // =====================================================
  // ACTUALIZAR EXISTENCIAS
  // =====================================================

  const actualizarExistencias = async () => {
    setActualizandoStock(true)

    try {
      const resultado = await api.productos()
      const productosActualizados = resultado.productos || []

      setProductos(productosActualizados)

      // Actualizar también los productos que ya están en el carrito.
      setCarrito((prev) =>
        prev.map((item) => {
          const actualizado = productosActualizados.find(
            (p) =>
              Number(p.producto_id) ===
              Number(item.producto.producto_id)
          )

          if (!actualizado) return item

          const disponible = Number(actualizado.disponible ?? 0)

          return {
            ...item,
            producto: actualizado,
            cantidad: Math.min(item.cantidad, disponible),
          }
        }).filter((item) => item.cantidad > 0)
      )

      setMensaje({
        color: 'success',
        texto: 'Existencias actualizadas correctamente.',
      })

    } catch (err) {
      setMensaje({
        color: 'danger',
        texto: err.message,
      })
    } finally {
      setActualizandoStock(false)
    }
  }

  // =====================================================
  // CATEGORÍAS Y FILTROS
  // =====================================================

  const categorias = useMemo(
    () => [
      'Todos',
      ...new Set(
        productos
          .map((p) => p.categoria)
          .filter(Boolean)
      ),
    ],
    [productos]
  )

  const visibles = productos.filter(
    (p) =>
      (categoria === 'Todos' || p.categoria === categoria) &&
      String(p.nombre || '')
        .toLowerCase()
        .includes(busqueda.toLowerCase())
  )

  // =====================================================
  // ESTADO DE STOCK
  // =====================================================

  const obtenerEstadoStock = (producto) => {
    const disponible = Number(producto.disponible ?? 0)
    const minimo = Number(producto.stock_minimo ?? 0)

    if (
      disponible <= 0 ||
      producto.estado_stock === 'AGOTADO'
    ) {
      return 'AGOTADO'
    }

    if (
      producto.estado_stock === 'STOCK_BAJO' ||
      (minimo > 0 && disponible <= minimo)
    ) {
      return 'STOCK_BAJO'
    }

    return 'DISPONIBLE'
  }

  // =====================================================
  // CARRITO
  // =====================================================

  const agregar = (producto) => {
    if (obtenerEstadoStock(producto) === 'AGOTADO') {
      setMensaje({
        color: 'danger',
        texto: `${producto.nombre} está agotado.`,
      })
      return
    }

    setCarrito((prev) => {
      const existe = prev.find(
        (i) =>
          Number(i.producto.producto_id) ===
          Number(producto.producto_id)
      )

      const actual = existe ? existe.cantidad : 0
      const disponible = Number(producto.disponible ?? 0)

      if (actual + 1 > disponible) {
        setMensaje({
          color: 'warning',
          texto: `Solo quedan ${disponible} unidades de ${producto.nombre}.`,
        })
        return prev
      }

      return existe
        ? prev.map((i) =>
            Number(i.producto.producto_id) ===
            Number(producto.producto_id)
              ? { ...i, cantidad: i.cantidad + 1 }
              : i
          )
        : [...prev, { producto, cantidad: 1 }]
    })
  }

  const cambiarCantidad = (id, delta) => {
    setCarrito((prev) =>
      prev
        .map((i) => {
          if (Number(i.producto.producto_id) !== Number(id)) {
            return i
          }

          const max = Number(i.producto.disponible ?? 0)

          return {
            ...i,
            cantidad: Math.min(
              Math.max(i.cantidad + delta, 0),
              max
            ),
          }
        })
        .filter((i) => i.cantidad > 0)
    )
  }

  // =====================================================
  // TOTALES
  // =====================================================

  const subtotal = carrito.reduce(
    (acc, i) =>
      acc + Number(i.producto.precio_venta) * i.cantidad,
    0
  )

  const iva = subtotal * IVA
  const total = subtotal + iva

  // =====================================================
  // REGISTRAR CLIENTE
  // =====================================================

  const guardarCliente = async (e) => {
    e.preventDefault()
    setErrorCliente('')

    const problema = validarCliente(nuevoCliente)

    if (problema) {
      setErrorCliente(problema)
      return
    }

    setGuardandoCliente(true)

    try {
      const data = await api.crearCliente(nuevoCliente)

      setClientes((prev) =>
        [...prev, data.cliente].sort(
          (a, b) => a.nombre.localeCompare(b.nombre)
        )
      )

      setClienteId(String(data.cliente.cliente_id))
      setNuevoCliente(CLIENTE_VACIO)
      setModalCliente(false)

    } catch (err) {
      setErrorCliente(err.message)
    } finally {
      setGuardandoCliente(false)
    }
  }

  // =====================================================
  // COBRAR
  // =====================================================

  const cobrar = async () => {
    setMensaje(null)

    if (!turno?.abierto) {
      setMensaje({
        color: 'warning',
        texto: 'No tienes un turno de caja abierto.',
      })
      return
    }

    if (carrito.length === 0) {
      setMensaje({
        color: 'warning',
        texto: 'El pedido está vacío.',
      })
      return
    }

    if (tipoDocumento === 'CCF' && !clienteId) {
      setMensaje({
        color: 'warning',
        texto: 'Para un CCF debes seleccionar o registrar un cliente.',
      })
      return
    }

    setEnviando(true)

    try {
      // Comprobar que el stock no haya cambiado antes de cobrar.
      const catalogoActualizado = await api.productos()
      const productosActualizados = catalogoActualizado.productos || []

      setProductos(productosActualizados)

      for (const item of carrito) {
        const productoActual = productosActualizados.find(
          (p) =>
            Number(p.producto_id) ===
            Number(item.producto.producto_id)
        )

        if (!productoActual) {
          throw new Error(
            `El producto ${item.producto.nombre} ya no está disponible.`
          )
        }

        const disponible = Number(productoActual.disponible ?? 0)

        if (item.cantidad > disponible) {
          throw new Error(
            `Stock insuficiente para ${productoActual.nombre}. Disponibles: ${disponible}.`
          )
        }
      }

      const data = await api.crearPedido({
        tipoDocumento,
        metodoPago,
        clienteId:
          tipoDocumento === 'CCF'
            ? Number(clienteId)
            : null,
        detalles: carrito.map((i) => ({
          producto_id: i.producto.producto_id,
          cantidad: i.cantidad,
        })),
      })

      const cliente = clientes.find(
        (c) => String(c.cliente_id) === String(clienteId)
      )

      setComprobante({
        ...data.facturacion,
        venta_id: data.venta_id,
        metodoPago,
        cliente: tipoDocumento === 'CCF' ? cliente : null,
        items: carrito,
      })

      setCarrito([])
      setClienteId('')
      setTipoDocumento('FACTURA')

      // Actualizar existencias después de la venta.
      const actualizados = await api.productos()
      setProductos(actualizados.productos || [])

    } catch (err) {
      setMensaje({
        color: 'danger',
        texto: err.message,
      })

      // Intentar actualizar el catálogo para reflejar el stock real.
      try {
        const actualizados = await api.productos()
        setProductos(actualizados.productos || [])
      } catch {
        // Se conserva el catálogo anterior si falla la consulta.
      }

    } finally {
      setEnviando(false)
    }
  }

  if (cargando) {
    return (
      <div className="text-center mt-5">
        <Spinner />
      </div>
    )
  }

  const sinCaja = !turno?.abierto

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
        <h2 className="fw-bold mb-0">Punto de venta</h2>

        <Button
          color="secondary"
          outline
          size="sm"
          disabled={actualizandoStock || enviando}
          onClick={actualizarExistencias}
        >
          {actualizandoStock ? (
            <Spinner size="sm" />
          ) : (
            <i className="bi bi-arrow-clockwise me-1" />
          )}
          Actualizar existencias
        </Button>
      </div>

      {sinCaja && (
        <Alert color="warning">
          No hay un turno de caja abierto asignado.
          Se necesita abrir una caja para poder cobrar.
        </Alert>
      )}

      {mensaje && (
        <Alert
          color={mensaje.color}
          toggle={() => setMensaje(null)}
        >
          {mensaje.texto}
        </Alert>
      )}

      <Row>
        {/* CATÁLOGO */}
        <Col lg="8" className="mb-4">
          <div className="d-flex flex-wrap gap-2 mb-3">
            <Input
              placeholder="Buscar producto..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              style={{ maxWidth: 240 }}
            />

            <ButtonGroup className="flex-wrap">
              {categorias.map((c) => (
                <Button
                  key={c}
                  size="sm"
                  color={
                    categoria === c
                      ? 'warning'
                      : 'outline-secondary'
                  }
                  onClick={() => setCategoria(c)}
                >
                  {c}
                </Button>
              ))}
            </ButtonGroup>
          </div>

          <Row className="g-3">
            {visibles.map((p) => {
              const estado = obtenerEstadoStock(p)
              const agotado = estado === 'AGOTADO'
              const stockBajo = estado === 'STOCK_BAJO'

              return (
                <Col
                  key={p.producto_id}
                  xs="6"
                  md="4"
                  xl="3"
                >
                  <Card
                    className="producto-card h-100 border-0 shadow-sm overflow-hidden"
                    style={
                      agotado
                        ? {
                            opacity: 0.55,
                            cursor: 'not-allowed',
                          }
                        : { cursor: 'pointer' }
                    }
                    onClick={() => agregar(p)}
                  >
                    {imagenDeProducto(p.codigo) ? (
                      <img
                        src={imagenDeProducto(p.codigo)}
                        alt={p.nombre}
                        loading="lazy"
                        style={{
                          width: '100%',
                          aspectRatio: '4 / 3',
                          objectFit: 'cover',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div
                        className="d-flex align-items-center justify-content-center bg-light text-muted"
                        style={{ aspectRatio: '4 / 3' }}
                      >
                        <i className="bi bi-image fs-1" />
                      </div>
                    )}

                    <CardBody>
                      <div className="fw-semibold">
                        {p.nombre}
                      </div>

                      <small className="text-muted">
                        {p.categoria}
                      </small>

                      <div className="fw-bold text-warning-emphasis mt-2">
                        {money(p.precio_venta)}
                      </div>

                      {agotado ? (
                        <div className="mt-2">
                          <Badge color="danger">
                            Agotado
                          </Badge>
                          <div className="small text-danger mt-1">
                            Sin existencias
                          </div>
                        </div>
                      ) : stockBajo ? (
                        <div className="mt-2">
                          <Badge color="warning" text="dark">
                            Stock bajo
                          </Badge>
                          <div className="small text-warning-emphasis mt-1">
                            Disponibles: {p.disponible}
                          </div>
                          <div className="small text-muted">
                            Mínimo: {p.stock_minimo ?? 0}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2">
                          <Badge color="success">
                            Disponible
                          </Badge>
                          <div className="small text-muted mt-1">
                            Disponibles: {p.disponible}
                          </div>
                        </div>
                      )}
                    </CardBody>
                  </Card>
                </Col>
              )
            })}

            {visibles.length === 0 && (
              <p className="text-muted">
                No hay productos para mostrar.
              </p>
            )}
          </Row>
        </Col>

        {/* PEDIDO */}
        <Col lg="4">
          <Card className="shadow-sm border-0">
            <CardBody>
              <h5 className="fw-bold">Pedido</h5>

              <ButtonGroup className="w-100 mb-3">
                <Button
                  color={
                    tipoDocumento === 'FACTURA'
                      ? 'dark'
                      : 'outline-dark'
                  }
                  onClick={() => setTipoDocumento('FACTURA')}
                >
                  Consumidor final
                </Button>

                <Button
                  color={
                    tipoDocumento === 'CCF'
                      ? 'dark'
                      : 'outline-dark'
                  }
                  onClick={() => setTipoDocumento('CCF')}
                >
                  Crédito fiscal
                </Button>
              </ButtonGroup>

              {tipoDocumento === 'CCF' && (
                <FormGroup>
                  <Label className="small mb-1">
                    Cliente
                  </Label>

                  <div className="d-flex gap-2">
                    <Input
                      type="select"
                      value={clienteId}
                      onChange={(e) =>
                        setClienteId(e.target.value)
                      }
                    >
                      <option value="">
                        Seleccionar cliente...
                      </option>

                      {clientes.map((c) => (
                        <option
                          key={c.cliente_id}
                          value={c.cliente_id}
                        >
                          {c.nombre} ({c.documento})
                        </option>
                      ))}
                    </Input>

                    <Button
                      color="outline-secondary"
                      onClick={() => setModalCliente(true)}
                    >
                      +
                    </Button>
                  </div>
                </FormGroup>
              )}

              {carrito.length === 0 ? (
                <p className="text-muted small">
                  Toca un producto para agregarlo.
                </p>
              ) : (
                <Table
                  size="sm"
                  borderless
                  className="align-middle"
                >
                  <tbody>
                    {carrito.map(({ producto, cantidad }) => (
                      <tr key={producto.producto_id}>
                        <td>
                          <div className="fw-semibold small">
                            {producto.nombre}
                          </div>

                          <div className="text-muted small">
                            {money(
                              Number(producto.precio_venta) *
                              cantidad
                            )}
                          </div>
                        </td>

                        <td className="text-end text-nowrap">
                          <Button
                            size="sm"
                            color="light"
                            onClick={() =>
                              cambiarCantidad(
                                producto.producto_id,
                                -1
                              )
                            }
                          >
                            −
                          </Button>

                          <span className="mx-2">
                            {cantidad}
                          </span>

                          <Button
                            size="sm"
                            color="light"
                            disabled={
                              cantidad >=
                              Number(producto.disponible ?? 0)
                            }
                            onClick={() =>
                              cambiarCantidad(
                                producto.producto_id,
                                1
                              )
                            }
                          >
                            +
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}

              <FormGroup>
                <Label className="small mb-1">
                  Método de pago
                </Label>

                <Input
                  type="select"
                  value={metodoPago}
                  onChange={(e) =>
                    setMetodoPago(e.target.value)
                  }
                >
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TARJETA">Tarjeta</option>
                  <option value="BITCOIN">Bitcoin</option>
                  <option value="CHIVO_WALLET">Chivo Wallet</option>
                </Input>
              </FormGroup>

              <div className="border-top pt-2 small">
                <div className="d-flex justify-content-between">
                  <span>Subtotal</span>
                  <span>{money(subtotal)}</span>
                </div>

                <div className="d-flex justify-content-between">
                  <span>IVA 13%</span>
                  <span>{money(iva)}</span>
                </div>

                <div className="d-flex justify-content-between fs-5 fw-bold">
                  <span>Total</span>
                  <span>{money(total)}</span>
                </div>
              </div>

              <Button
                color="warning"
                block
                className="mt-3 fw-semibold"
                disabled={
                  enviando ||
                  sinCaja ||
                  carrito.length === 0
                }
                onClick={cobrar}
              >
                {enviando ? (
                  <Spinner size="sm" />
                ) : (
                  'Cobrar'
                )}
              </Button>
            </CardBody>
          </Card>
        </Col>
      </Row>

      {/* MODAL: REGISTRAR CLIENTE */}
      <Modal
        isOpen={modalCliente}
        toggle={() => setModalCliente(false)}
      >
        <ModalHeader toggle={() => setModalCliente(false)}>
          Registrar cliente
        </ModalHeader>

        <Form onSubmit={guardarCliente} noValidate>
          <ModalBody>
            <FormGroup>
              <Label className="small mb-1">
                Nombre <span className="text-danger">*</span>
              </Label>

              <Input
                value={nuevoCliente.nombre}
                onChange={(e) =>
                  setNuevoCliente({
                    ...nuevoCliente,
                    nombre: e.target.value,
                  })
                }
                maxLength={150}
              />
            </FormGroup>

            <FormGroup>
              <Label className="small mb-1">
                Documento (NIT / DUI)
                <span className="text-danger">*</span>
              </Label>

              <Input
                value={nuevoCliente.documento}
                onChange={(e) =>
                  setNuevoCliente({
                    ...nuevoCliente,
                    documento: soloDocumento(e.target.value),
                  })
                }
                inputMode="numeric"
                maxLength={17}
              />

              <small className="text-muted">
                DUI de 9 dígitos o NIT de 14 dígitos.
              </small>
            </FormGroup>

            <FormGroup>
              <Label className="small mb-1">
                Teléfono (opcional)
              </Label>

              <Input
                value={nuevoCliente.telefono}
                onChange={(e) =>
                  setNuevoCliente({
                    ...nuevoCliente,
                    telefono: soloTelefono(e.target.value),
                  })
                }
                inputMode="numeric"
                maxLength={9}
              />
            </FormGroup>

            <FormGroup>
              <Label className="small mb-1">
                Correo (opcional)
              </Label>

              <Input
                type="email"
                value={nuevoCliente.correo}
                onChange={(e) =>
                  setNuevoCliente({
                    ...nuevoCliente,
                    correo: e.target.value,
                  })
                }
                maxLength={150}
              />
            </FormGroup>

            {errorCliente && (
              <Alert color="danger" className="py-2 mb-0">
                {errorCliente}
              </Alert>
            )}
          </ModalBody>

          <ModalFooter>
            <Button
              color="secondary"
              type="button"
              onClick={() => setModalCliente(false)}
            >
              Cancelar
            </Button>

            <Button
              color="warning"
              disabled={guardandoCliente}
            >
              {guardandoCliente ? 'Guardando...' : 'Guardar'}
            </Button>
          </ModalFooter>
        </Form>
      </Modal>

      {/* MODAL: COMPROBANTE */}
      <Modal
        isOpen={!!comprobante}
        toggle={() => setComprobante(null)}
        centered
      >
        <ModalHeader
          toggle={() => setComprobante(null)}
          className="no-print"
        >
          Venta registrada
        </ModalHeader>

        {comprobante && (
          <ModalBody className="comprobante">
            <div className="text-center mb-3">
              <h5 className="fw-bold mb-0">
                Restaurante Orígenes SV
              </h5>

              <div className="small text-muted">
                {nombreDocumento(
                  comprobante.tipoDocumento === 'CCF'
                    ? 'CCF'
                    : 'FACTURA'
                )}
              </div>

              <Badge color="dark" className="mt-2">
                {comprobante.serie} · N.º {comprobante.numero}
              </Badge>
            </div>

            {comprobante.cliente && (
              <div className="small mb-2">
                <strong>Cliente:</strong>{' '}
                {comprobante.cliente.nombre}
                {' '}({comprobante.cliente.documento})
              </div>
            )}

            <Table size="sm" borderless>
              <tbody>
                {comprobante.items.map(({ producto, cantidad }) => (
                  <tr key={producto.producto_id}>
                    <td>
                      {cantidad} × {producto.nombre}
                    </td>

                    <td className="text-end">
                      {money(
                        Number(producto.precio_venta) * cantidad
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>

            <div className="border-top pt-2 small">
              <div className="d-flex justify-content-between">
                <span>Subtotal</span>
                <span>{money(comprobante.subtotal)}</span>
              </div>

              <div className="d-flex justify-content-between">
                <span>IVA 13%</span>
                <span>{money(comprobante.iva)}</span>
              </div>

              <div className="d-flex justify-content-between fs-5 fw-bold">
                <span>Total</span>
                <span>{money(comprobante.total)}</span>
              </div>

              <div className="text-muted mt-1">
                Pago sugerido: {comprobante.metodoPago.replace('_', ' ')}
              </div>

              <Alert color="warning" className="mt-2 mb-0 no-print">
                Este pedido quedó <strong>pendiente de pago</strong>. El stock
                todavía no se descuenta. Para cobrarlo y descontar el
                inventario, andá a <strong>Caja y turnos → Pedidos
                pendientes de pago</strong> y presioná "Cobrar".
              </Alert>
            </div>
          </ModalBody>
        )}

        <ModalFooter className="no-print">
          <Button
            color="outline-secondary"
            onClick={() => window.print()}
          >
            Imprimir
          </Button>

          <Button
            color="warning"
            onClick={() => setComprobante(null)}
          >
            Nueva venta
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  )
}
