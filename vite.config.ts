import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // The app, and the loop lab used to develop the animations.
      input: { main: 'index.html', lab: 'lab.html' },
    },
  },
})
