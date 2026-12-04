import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const root = createRoot(document.getElementById('root')!)

// Demo: la app real corre dentro de un iframe con un selector de vista
// (computadora / tablet / móvil). Dentro del iframe (o con ?embed=1) se muestra solo la app.
const embedded =
  window.self !== window.top || new URLSearchParams(window.location.search).has('embed')

if (embedded) {
  // Informa la ruta al marco para que la URL de la barra de direcciones siga siendo compartible
  if (window.self !== window.top) {
    // HashRouter navega con pushState, que no dispara "hashchange": se compara la ruta periódicamente
    let last = window.location.hash
    window.setInterval(() => {
      if (window.location.hash !== last) {
        last = window.location.hash
        window.parent.postMessage({ type: 'demo-hash', hash: last }, window.location.origin)
      }
    }, 400)
  }
  import('./App.tsx').then(({ default: App }) =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
} else {
  import('./demo/DemoFrame.tsx').then(({ default: DemoFrame }) =>
    root.render(
      <StrictMode>
        <DemoFrame />
      </StrictMode>,
    ),
  )
}
