export type LocalRead<T> = {
  value: T
  error: 'unavailable' | 'invalid' | null
}

export function readLocal<T>(
  key: string,
  fallback: T,
  validate: (value: unknown) => value is T,
): LocalRead<T> {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(key)
  } catch {
    return { value: fallback, error: 'unavailable' }
  }
  if (raw === null) return { value: fallback, error: null }

  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { value: fallback, error: 'invalid' }
  }
  return validate(value)
    ? { value, error: null }
    : { value: fallback, error: 'invalid' }
}

export function writeLocal(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // Storage can be disabled or over quota even if earlier reads succeeded.
    return false
  }
}
