import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** 題庫含答案，只由伺服器在登入後提供，不放進任何公開的網站檔案。 */
function keepBankPrivate(): Plugin {
  let out = '';
  return {
    name: 'keep-bank-private',
    apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir); },
    closeBundle() { rmSync(join(out, 'questions.json'), { force: true }); },
  };
}

export default defineConfig({
  base: '/waterhero/',
  plugins: [keepBankPrivate()],
  build: { target: 'es2020', rollupOptions:{input:['index.html','arena.html']} },
});
