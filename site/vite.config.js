import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import crypto from 'node:crypto'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { seoPlugin } from './seo.config.js'

// Model sizes (for the loading progress bar) and one content hash for all models (put in their URLs,
// so browsers can cache them for good and still never see a stale one after a new build).
// the date of the last commit, shown as "Last updated" (today's date where git is not available)
function buildDate() {
  try {
    return execSync('git log -1 --format=%cI', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || new Date().toISOString()
  } catch {
    return new Date().toISOString()
  }
}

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
      __BUILD_DATE__: JSON.stringify(buildDate()),
      __MODEL_SIZES__: JSON.stringify(sizes),
      __MODEL_VERSION__: JSON.stringify(version),
    },
    build: { chunkSizeWarningLimit: 1600 },
  }
})
