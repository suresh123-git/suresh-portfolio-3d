import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { seoPlugin } from './seo.config.js'

// Model sizes (for the loading progress bar) and one content hash for all models (put in their URLs,
// so browsers can cache them for good and still never see a stale one after a new build).
function modelInfo() {
  const dir = path.resolve(import.meta.dirname, 'public/models')
  const sizes = {}
  const hash = crypto.createHash('sha1')
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort()) {
    const buf = fs.readFileSync(path.join(dir, f))
    sizes[f.replace(/\.glb$/, '')] = buf.length
    hash.update(f).update(buf)
  }
  return { sizes, version: hash.digest('hex').slice(0, 10) }
}

export default defineConfig(() => {
  const { sizes, version } = modelInfo()
  return {
    base: './',
    plugins: [react(), seoPlugin()],
    define: {
      __MODEL_SIZES__: JSON.stringify(sizes),
      __MODEL_VERSION__: JSON.stringify(version),
    },
    build: { chunkSizeWarningLimit: 1600 },
  }
})
