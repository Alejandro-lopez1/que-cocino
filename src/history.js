import { isValidRecipe } from './api.js'
import { DIFFICULTIES, LIMITS, TIME_OPTIONS } from './constants.js'

export const HISTORY_KEY = 'que-cocino:history:v1'
export const HISTORY_LIMIT = 30

const MAX_ID_LENGTH = 100

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFilledText(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidDate(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function isValidRestrictionList(restrictions) {
  return (
    Array.isArray(restrictions) &&
    restrictions.length <= LIMITS.maxRestrictions &&
    restrictions.every(
      (item) =>
        isFilledText(item) && item.length <= LIMITS.maxIngredientLength,
    )
  )
}

function isValidPreferences(preferences) {
  return (
    isObject(preferences) &&
    TIME_OPTIONS.includes(preferences.timeMinutes) &&
    Number.isInteger(preferences.servings) &&
    preferences.servings >= LIMITS.minServings &&
    preferences.servings <= LIMITS.maxServings &&
    DIFFICULTIES.includes(preferences.difficulty) &&
    isValidRestrictionList(preferences.restrictions)
  )
}

/**
 * Valida una entrada completa antes de aceptarla desde localStorage o de
 * mostrarla en la interfaz. Cualquier dato corrupto se descarta.
 */
export function isValidHistoryEntry(value) {
  return (
    isObject(value) &&
    isFilledText(value.id) &&
    value.id.length <= MAX_ID_LENGTH &&
    isValidDate(value.createdAt) &&
    Array.isArray(value.ingredients) &&
    value.ingredients.length >= LIMITS.minIngredients &&
    value.ingredients.length <= LIMITS.maxIngredients &&
    value.ingredients.every(
      (item) =>
        isFilledText(item) && item.length <= LIMITS.maxIngredientLength,
    ) &&
    isValidPreferences(value.preferences) &&
    Array.isArray(value.recipes) &&
    value.recipes.length === 3 &&
    value.recipes.every(isValidRecipe)
  )
}

function createId() {
  const cryptoObj = globalThis.crypto
  if (typeof cryptoObj?.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }

  return `hist-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`
}

/**
 * Construye una entrada del historial a partir de una generación exitosa.
 * El id y la fecha son inyectables para poder testear sin depender del reloj.
 */
export function createHistoryEntry(
  { ingredients, preferences, recipes },
  { id, now } = {},
) {
  const date = new Date(now ?? Date.now())

  return {
    id: id ?? createId(),
    createdAt: date.toISOString(),
    ingredients: [...ingredients],
    preferences: {
      timeMinutes: preferences.timeMinutes,
      servings: preferences.servings,
      difficulty: preferences.difficulty,
      restrictions: [...(preferences.restrictions ?? [])],
    },
    recipes: [...recipes],
  }
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage

  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/**
 * Cliente de historial sobre localStorage. Nunca lanza por errores de
 * almacenamiento: devuelve el resultado para que la aplicación decida qué
 * mostrar y siga funcionando.
 */
export function createHistory(storage) {
  function load() {
    const target = resolveStorage(storage)

    if (!target) {
      return { entries: [], ok: false, reason: 'unavailable' }
    }

    let raw
    try {
      raw = target.getItem(HISTORY_KEY)
    } catch {
      return { entries: [], ok: false, reason: 'read' }
    }

    if (raw === null || raw === undefined) {
      return { entries: [], ok: true }
    }

    if (typeof raw !== 'string') {
      return { entries: [], ok: false, reason: 'corrupt' }
    }

    if (raw.trim() === '') {
      return { entries: [], ok: true }
    }

    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { entries: [], ok: false, reason: 'corrupt' }
    }

    if (!Array.isArray(parsed)) {
      return { entries: [], ok: false, reason: 'corrupt' }
    }

    const seen = new Set()
    const valid = []

    for (const item of parsed) {
      if (!isValidHistoryEntry(item) || seen.has(item.id)) continue
      seen.add(item.id)
      valid.push(item)
    }

    if (valid.length === 0 && parsed.length > 0) {
      return { entries: [], ok: false, reason: 'corrupt' }
    }

    valid.sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    )

    return { entries: valid.slice(0, HISTORY_LIMIT), ok: true }
  }

  function save(entry) {
    const current = load()
    const target = resolveStorage(storage)

    if (!isValidHistoryEntry(entry)) {
      return { ok: false, reason: 'invalid', entries: current.entries }
    }

    const entries = [
      entry,
      ...current.entries.filter((item) => item.id !== entry.id),
    ].slice(0, HISTORY_LIMIT)

    if (!target) {
      return { ok: false, reason: 'unavailable', entries }
    }

    try {
      target.setItem(HISTORY_KEY, JSON.stringify(entries))
      return { ok: true, entries }
    } catch {
      return { ok: false, reason: 'write', entries }
    }
  }

  return { load, save }
}
