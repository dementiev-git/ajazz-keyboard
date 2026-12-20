import { defineConfig } from 'vite'

// GitHub Pages serves this app from https://dementiev-git.github.io/ajazz-keyboard/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/ajazz-keyboard/' : '/',
}))
