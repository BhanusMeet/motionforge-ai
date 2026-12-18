import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import { EXERCISES, exercisePath } from './src/exercises/catalog.js'

// Lets the browser itself enforce where data can go: the built app can only talk to its own origin and
// to its Supabase project. Build only, because the dev server relies on inline scripts.
const policy = (supabaseUrl) => [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  `connect-src 'self' blob: data: ${supabaseUrl ? new URL(supabaseUrl).origin : ''}`.trim(),
  "img-src 'self' data: blob:",
  "media-src 'self' blob: mediastream:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "form-action 'self'",
  "base-uri 'self'",
].join('; ')

const contentSecurityPolicy = (supabaseUrl) => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy(supabaseUrl) }, injectTo: 'head-prepend' },
  ],
})

// Every page gets its own index.html, so refreshing or sharing a link works on any static host.
const PAGES = [
  '/login', '/register', '/forgot-password', '/reset-password', '/welcome', '/profile', '/admin',
  '/gym', '/martial-arts', '/progress', '/settings', ...EXERCISES.map(exercisePath),
]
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

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), contentSecurityPolicy(loadEnv(mode, process.cwd()).VITE_SUPABASE_URL), pageFiles],
  test: { include: ['src/**/*.test.js', 'supabase/tests/**/*.test.js'] },
}))
