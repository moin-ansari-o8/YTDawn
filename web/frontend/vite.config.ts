import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // During `npm run dev` the Python server must be running on 8765.
    proxy: { '/api': 'http://127.0.0.1:8765' },
  },
});
