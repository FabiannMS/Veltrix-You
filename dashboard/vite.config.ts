import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

const isAndroidTarget = process.env.VITE_APP_TARGET === 'android';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'veltrix-android-html',
      transformIndexHtml(html) {
        if (!isAndroidTarget) return html;
        return html
          .replace(
            /<title>.*?<\/title>/,
            '<title>Veltrix</title>'
          )
          .replace(
            /<meta name="description" content=".*?" \/>/,
            '<meta name="description" content="Veltrix — Asistente y panel de IA multi-proveedor compatible con OpenAI, Anthropic, Gemini, Groq y OpenRouter." />'
          );
      },
    },
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
