# MyBurgers POS · Demo interactiva

Demo para portfolio de una aplicación real de gestión gastronómica (móvil y escritorio) usada por un negocio de comida.
**Corre 100% en el navegador**: sin servidor, sin base de datos, sin cuentas. Los datos son ficticios y viven en memoria
(al recargar la página vuelven al estado inicial).

> Es una reconstrucción independiente de la interfaz y de las reglas de negocio. No contiene código, credenciales,
> URLs de servidores ni datos de la aplicación real.

## Qué se puede probar

| Pantalla | Qué hace |
|---|---|
| **Inicio** | Resumen del día, variación vs ayer, pedidos urgentes, ganancia real (ingresos − costo de mercadería − gastos), gráfico 7D/30D, notificaciones |
| **Nueva venta (POS)** | Búsqueda y categorías, carrito, cliente opcional, 4 métodos de pago (incluye "cobrar después"), descuento automático de stock |
| **Ventas** | Filtros (hoy/7 días/mes/rango), gráfico, más vendidos, confirmación de cobros pendientes, export a PDF |
| **Stock** | Insumos con alertas de stock bajo, filtros, orden, alta/edición/baja |
| **Pedidos** | Agrupados en atrasados/hoy/próximos, seña y saldo, flujo pendiente → listo → entregado |
| **Presupuestos** | Para eventos, con descuento; al aceptarlos se convierten en un pedido |
| **Gastos** | Por categoría y período; los de ingredientes/packaging pueden sumar stock |
| **Producción** | Elabora un lote, valida stock, descuenta insumos y registra venta |
| **Calculadora de costos** | Costo por unidad, margen objetivo → precio sugerido, sincroniza el precio del menú |
| **Menú, Clientes, Recetario, Reporte de compras, Perfil** | CRUD, historial por cliente, compras necesarias según pedidos, tema claro/oscuro, restablecer datos |

## Reglas de negocio reconstruidas

- Costo unitario = (ingredientes + packaging) ÷ rendimiento + otros gastos.
- Precio sugerido = costo ÷ (1 − margen).
- Cada venta descuenta `cantidad_receta ÷ rendimiento × unidades` de cada insumo (nunca baja de 0).
- Venta "pendiente" no cuenta en ingresos hasta confirmar el cobro.
- Presupuesto aceptado → pedido pendiente vinculado.

## Stack

React 19 · TypeScript · Vite · Tailwind CSS v4 · Recharts · lucide-react · jsPDF (carga bajo demanda).
Estado global en memoria con Context (`src/lib/store.tsx`); datos de ejemplo generados en `src/lib/seed.ts`.
Usa `HashRouter` y `base: './'`, así funciona en cualquier hosting estático.

## Ejecutar

```bash
npm install
npm run dev       # desarrollo
npm run build     # genera dist/
npm run preview   # sirve dist/
```

## Publicar

Subir el contenido de `dist/` a GitHub Pages, Vercel o Netlify (no requiere variables de entorno).
