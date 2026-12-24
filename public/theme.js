// Runs before first paint so a saved theme never flashes. See src/app/theme.svelte.ts.
try {
  document.querySelector('meta[name="color-scheme"]').content = localStorage.getItem('color-scheme') ?? 'light'
} catch {}
