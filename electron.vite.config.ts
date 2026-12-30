import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {
    build: { rollupOptions: { input: 'src/main/index.ts' } }
  },
  preload: {
    build: {
      rollupOptions: {
        input: ['src/preload/voice.ts', 'src/preload/app.ts'],
        // Sandboxed preload scripts must be CommonJS.
        output: { format: 'cjs', entryFileNames: '[name].cjs' }
      }
    }
  },
  renderer: {
    root: 'src/renderer',
    build: {
      rollupOptions: {
        input: {
          voice: resolve('src/renderer/voice.html'),
          history: resolve('src/renderer/history.html'),
          settings: resolve('src/renderer/settings.html'),
          welcome: resolve('src/renderer/welcome.html')
        }
      }
    }
  }
})
