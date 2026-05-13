import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    /** `npm run dev` で既定ブラウザが開きます */
    open: true,
  },
});
