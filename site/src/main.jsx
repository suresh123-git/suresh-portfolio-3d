import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/baloo-2/700.css'
import '@fontsource/baloo-2/800.css'
import '@fontsource/outfit/400.css'
import '@fontsource/outfit/600.css'
import './index.css'
import Plain from './Plain.jsx'
import { stops } from './data.js'
import { fetchEarly, modelsFor } from './scene/files.js'

// The 3D city (three.js and everything around it) is its own download, so the plain page stays small.
const App = lazy(() => import('./App.jsx'))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

const plain = new URLSearchParams(location.search).has('plain')
const webgl = !plain && hasWebGL()
// the train and the first station download side by side with the 3D code, not after it
if (webgl) fetchEarly(['train', ...modelsFor((stops.find((s) => '#' + s.id === location.hash) || stops[0]).id)])

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {plain || !webgl ? (
      <Plain reason={plain ? null : 'This browser has 3D graphics (WebGL) turned off, so here is the text version.'} />
    ) : (
      <Suspense fallback={<div className="loading"><div><span className="logo big">LS</span><p>Building the city…</p></div></div>}>
        <App />
      </Suspense>
    )}
  </StrictMode>,
)
