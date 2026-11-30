import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Badge, Button } from 'reactstrap'
import { useAuth } from '../context/AuthContext'
import { GRUPOS, SECCIONES } from '../utils/permisos'
import logo from '../assets/Logo.png'
import banner from '../assets/banner.png'

const ESLOGAN = 'El sabor de nuestras raíces.'

const conMayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1)

// Fecha y hora que se actualizan solas (componente aparte para no
// volver a dibujar todo el Layout cada vez que cambia la hora)
function FechaHora() {
  const [ahora, setAhora] = useState(new Date())

  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 30000)
    return () => clearInterval(id)
  }, [])

  const fecha = conMayuscula(
    ahora.toLocaleDateString('es-SV', { weekday: 'long', day: 'numeric', month: 'long' })
  )
  const hora = ahora.toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="banner-fecha">
      {fecha} · {hora}
    </div>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuAbierto, setMenuAbierto] = useState(false) // solo se usa en celular

  // Ocultar/mostrar el menú lateral en pantallas grandes (se recuerda al recargar)
  const [sidebarOculto, setSidebarOculto] = useState(
    () => localStorage.getItem('sidebarOculto') === '1'
  )

  const alternarSidebar = () => {
    setSidebarOculto((prev) => {
      localStorage.setItem('sidebarOculto', prev ? '0' : '1')
      return !prev
    })
  }

  const salir = () => {
    logout()
    navigate('/login')
  }

  // Cada grupo muestra solo las secciones que el rol puede usar;
  // los grupos que quedan vacios no se dibujan.
  const grupos = GRUPOS.map((g) => ({
    ...g,
    secciones: g.secciones.filter((s) => s.roles.includes(user.rol)),
  })).filter((g) => g.secciones.length > 0)

  const actual = SECCIONES.find((s) => pathname.startsWith(s.to))

  return (
    <div className={`app-shell ${sidebarOculto ? 'sidebar-oculto' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-marca">
          {/*Escritorio: oculta el menú*/}
          <button
            type="button"
            className="btn-menu btn-menu-sidebar d-none d-md-inline-block"
            onClick={alternarSidebar}
            aria-label="Ocultar menú"
            title="Ocultar menú"
          >
            <i className="bi bi-list" />
          </button>

          <img src={logo} alt="Orígenes SV" className="marca-imagen" />

          {/*Celular: abre y cierra el menú*/}
          <button
            type="button"
            className="btn-menu d-md-none ms-auto"
            onClick={() => setMenuAbierto(!menuAbierto)}
            aria-label="Abrir menú"
          >
            <i className={`bi ${menuAbierto ? 'bi-x-lg' : 'bi-list'}`} />
          </button>
        </div>

        <div className={`sidebar-cuerpo ${menuAbierto ? 'abierto' : ''}`}>
          <nav className="flex-grow-1">
            {grupos.map((g) => (
              <div key={g.titulo} className="menu-grupo">
                <div className="menu-titulo">{g.titulo}</div>
                {g.secciones.map((s) => (
                  <NavLink
                    key={s.to}
                    to={s.to}
                    onClick={() => setMenuAbierto(false)}
                    className={({ isActive }) => `menu-link ${isActive ? 'activo' : ''}`}
                  >
                    <i className={`bi ${s.icono}`} />
                    <span>{s.label}</span>
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </div>
      </aside>

      <div className="contenido">
        {/*Banner superior: eslogan, fecha y ruta actual a la izquierda, sesion iniciada a la derecha*/}
        <header className="banner">
          <img src={banner} alt="" className="banner-imagen" />
          <div className="banner-capa" />

          <div className="banner-contenido">
            <div className="banner-izq">
              {/*Solo aparece cuando el menú está oculto, para poder volver a mostrarlo*/}
              {sidebarOculto && (
                <button
                  type="button"
                  className="btn-menu d-none d-md-inline-block"
                  onClick={alternarSidebar}
                  aria-label="Mostrar menú"
                  title="Mostrar menú"
                >
                  <i className="bi bi-list" />
                </button>
              )}

              <div>
                <p className="banner-eslogan">{ESLOGAN}</p>
                <FechaHora />
                {/*Ruta actual (hecha por el equipo, se conserva dentro del banner)*/}
                <div className="topbar-ruta">
                  <span className="text-muted">Orígenes SV</span>
                  {actual && (
                    <>
                      <span className="text-muted mx-2">/</span>
                      <strong>{actual.label}</strong>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="usuario-top">
              <div className="usuario-avatar">{user.nombre?.charAt(0).toUpperCase()}</div>
              <div className="usuario-datos d-none d-sm-block">
                <div className="usuario-nombre">{user.nombre}</div>
                <div className="usuario-sucursal">
                  <Badge className="rol-badge me-1">{user.rol}</Badge>
                  {user.sucursal?.nombre}
                </div>
              </div>
              <Button outline color="light" size="sm" onClick={salir} title="Cerrar sesión">
                <i className="bi bi-box-arrow-right" />{' '}
                <span className="d-none d-md-inline">Salir</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="p-3 p-md-4">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
