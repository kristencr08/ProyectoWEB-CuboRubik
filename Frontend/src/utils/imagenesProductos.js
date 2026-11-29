// Imágenes de los productos del punto de venta.
// Cada archivo de src/assets/productos se nombra con el CÓDIGO del producto en la base de datos
// (por ejemplo PUP-001.jpg). Vite no permite armar rutas de src/assets como texto, así que
// import.meta.glob lee la carpeta completa y entrega un objeto { ruta: url }.
const archivos = import.meta.glob('../assets/productos/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
})

// Se convierte a { 'PUP-001': '/assets/PUP-001-abc123.jpg', ... }
const porCodigo = {}
Object.entries(archivos).forEach(([ruta, url]) => {
  const codigo = ruta.split('/').pop().replace(/\.[^.]+$/, '').toUpperCase()
  porCodigo[codigo] = url
})

// Devuelve la url de la imagen, o null si el producto aún no tiene una
export const imagenDeProducto = (codigo) => porCodigo[String(codigo || '').toUpperCase()] || null
