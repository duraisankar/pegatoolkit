/** Choices that stay in this browser. Keep only how things are shown, never anything from a file. */
export function loadPrefs<T extends object>(key: string, base: T): T {
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
  } catch {
    return base
  }
}

export function savePrefs(key: string, prefs: object) {
  try {
    localStorage.setItem(key, JSON.stringify(prefs))
  } catch {
    // Storage may be blocked or full; the choices then last until the page closes.
  }
}
