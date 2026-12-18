import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { EXERCISES, exercisePath } from './src/exercises/catalog.js'

// Lets the browser itself enforce "nothing leaves this device": the built app can only talk to
// its own origin. Build only, because the dev server relies on inline scripts.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: mediastream:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
].join('; ')

const contentSecurityPolicy = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
}

// Every page gets its own index.html, so refreshing or sharing a link works on any static host.
const PAGES = ['/gym', '/martial-arts', '/progress', '/settings', ...EXERCISES.map(exercisePath)]
let outDir = 'dist'
const pageFiles = {
  name: 'page-files',
  apply: 'build',
  configResolved: (config) => {
    outDir = config.build.outDir
  },
  async closeBundle() {
    for (const page of PAGES) {
      await mkdir(join(outDir, page), { recursive: true })
      await copyFile(join(outDir, 'index.html'), join(outDir, page, 'index.html'))
    }
    await copyFile(join(outDir, 'index.html'), join(outDir, '404.html'))
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy, pageFiles],
  test: { include: ['src/**/*.test.js'] },
})
