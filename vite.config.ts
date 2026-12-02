import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
//
// Development proxy: the browser talks to the Vite origin only, and /api is forwarded to the
// Sync Billing API, so the session cookies are first-party and SameSite=Strict holds.
// The API checks two things this proxy must respect (docs/FRONTEND_AUTH_API_CONTRACT.md):
// - Origin: login, refresh and logout require Origin == CORS_ORIGIN. The browser's Origin
//   (for example http://localhost:5173) is forwarded unchanged, so run the API with
//   CORS_ORIGIN set to the Vite origin. The proxy never rewrites Origin.
// - Host: /api/admin answers 404 unless Host == PUBLIC_HOST (or ENFORCE_HOST_ROUTING=false).
//   SB_API_HOST_HEADER, when set, is sent as Host; otherwise the target's host is used.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'SB_')
  const target = env.SB_API_PROXY_TARGET || 'http://localhost:8080'
  const hostHeader = env.SB_API_HOST_HEADER
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target,
          changeOrigin: true,
          ...(hostHeader ? { headers: { host: hostHeader } } : {}),
        },
      },
    },
  }
})
