import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Keep the generated dictionary cacheable across visual changes.
          if (id.endsWith('/locales/numbers.json')) return 'numbers'
          if (id.endsWith('/locales/community.js')) return 'community'
          if (id.includes('/src/locales/')) return 'translations'
        }
      }
    }
  }
})
