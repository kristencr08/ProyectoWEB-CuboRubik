import { createContext, useContext, useState } from 'react'
import { api } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('user')) || null
    } catch {
      return null
    }
  })

  const login = async (usuario, clave) => {
    const data = await api.login(usuario, clave)
    localStorage.setItem('token', data.token)

    try {
      const resultado = await api.sucursales()
      return resultado.sucursales
    } catch (err) {
      localStorage.removeItem('token')
      throw err
    }
  }

  const seleccionarSucursal = async (sucursalId) => {
    const data = await api.seleccionarSucursal(sucursalId)
    localStorage.setItem('token', data.token)

    try {
      const perfil = await api.perfil()
      localStorage.setItem('user', JSON.stringify(perfil.usuario))
      setUser(perfil.usuario)
      return perfil.usuario
    } catch (err) {
      localStorage.removeItem('token')
      throw err
    }
  }

  const cancelarInicioSesion = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  const logout = () => {
    cancelarInicioSesion()
    sessionStorage.clear()
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{ user, login, seleccionarSucursal, cancelarInicioSesion, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
