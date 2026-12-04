import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// base relativa: la demo funciona en cualquier subcarpeta (GitHub Pages, Vercel, Netlify…)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
