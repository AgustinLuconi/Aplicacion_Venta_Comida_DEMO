# MyBurgers POS · Demo

Demo interactiva de **MyBurgers POS**, una aplicación real de punto de venta y gestión para negocios gastronómicos
(móvil y escritorio). El código de la interfaz y la lógica de negocio es el de la aplicación; lo único que cambia
es **de dónde salen los datos**: acá no hay servidor ni base de datos, todo corre en el navegador con datos ficticios
que se guardan en memoria (al recargar vuelven al estado inicial).

## Probarla

- **Login:** el botón de Google o cualquier email/contraseña abren una sesión de demostración. No se valida ni se envía nada.
- **Datos:** negocio ficticio con productos, insumos, clientes, 30 días de ventas, pedidos, presupuestos y gastos.
- Todo es editable: vender, descontar stock, producir, costear recetas, convertir presupuestos en pedidos, exportar PDF.

## Qué es igual y qué cambia respecto de la app real

| | App real | Esta demo |
|---|---|---|
| Interfaz, páginas, rutas, i18n (ES/EN/PT), reglas de negocio | `src/pages`, `src/components`, `src/contexts`, `src/i18n`, `src/utils`, `src/types` | **Idénticos** |
| Base de datos | Firebase Firestore | Memoria del navegador (`src/demo/firestore.ts`) |
| Autenticación | Firebase Auth (Google / email) | Sesión simulada (`src/demo/auth.ts`) |
| Imágenes | Firebase Storage | URLs locales de la sesión (`src/demo/storage.ts`) |
| Datos | Datos reales del negocio | Datos ficticios (`src/demo/seed.ts`) |
| Android / iOS (Capacitor), actualizador de APK | Incluidos | No incluidos (la demo es solo web) |
| Router | `BrowserRouter` | `HashRouter`, para funcionar en hosting estático sin reglas de reescritura |
| Diseño responsive | Pensada para móvil | Adaptada a tablet y escritorio: barra lateral desde 1024 px, contenido centrado, listas en grilla y paneles acotados (ver `Layout.tsx`, `index.css`) |
| Selector de vista (solo demo) | No existe | Botón siempre visible arriba para alternar computadora / tablet / móvil. La app corre dentro de un `iframe` redimensionado (`src/demo/DemoFrame.tsx`, `src/main.tsx`); con `?embed=1` se abre sin el marco |

El reemplazo del backend está en un solo punto: `vite.config.ts` redirige `firebase/firestore`, `firebase/auth` y
`firebase/storage` a los módulos de `src/demo/`, que implementan solo la parte de la API que usa la app
(`onSnapshot`, `addDoc`, `updateDoc`, `increment`, `writeBatch`, etc.). `src/firebase.ts` es el único archivo de
arranque que cambia: en la app real inicializa Firebase con las credenciales del proyecto.

## Stack

React 19 · TypeScript · Vite · Tailwind CSS v4 · React Router · Recharts · jsPDF · lucide-react · PWA.

## Ejecutar

```bash
npm install
npm run dev       # desarrollo
npm run build     # genera dist/
npm run preview   # sirve dist/
```

Para publicar basta subir `dist/` a GitHub Pages, Vercel o Netlify (no requiere variables de entorno).
