import { useEffect, useState } from 'react'

// Igual que useState, pero guarda el valor en sessionStorage para que
// sobreviva al cambiar de pantalla (y al recargar la página).
export function useEstadoPersistente(clave, valorInicial) {
  const [valor, setValor] = useState(() => {
    try {
      const guardado = sessionStorage.getItem(clave)
      return guardado !== null ? JSON.parse(guardado) : valorInicial
    } catch {
      return valorInicial
    }
  })

  useEffect(() => {
    try {
      sessionStorage.setItem(clave, JSON.stringify(valor))
    } catch {
      /* si el navegador no deja guardar, simplemente no persiste */
    }
  }, [clave, valor])

  return [valor, setValor]
}
