import { defineConfig } from 'vite';

export default defineConfig({
  base: '/waterhero/',
  build: { target: 'es2020', rollupOptions:{input:['index.html','arena.html']} },
});
