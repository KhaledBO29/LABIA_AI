import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { env } from 'node:process'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  preview: {
    port: 5173,
    allowedHosts: env.PREVIEW_ALLOWED_HOST ? [env.PREVIEW_ALLOWED_HOST] : [],
  },
})
