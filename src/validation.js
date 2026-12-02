import { DIFFICULTIES, LIMITS, TIME_OPTIONS } from './constants.js'

export function normalizeText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseIngredientList(raw) {
  return String(raw ?? '')
    .split(/[,\n;]/)
    .map(normalizeText)
    .filter((item) => item.length > 0)
}

export function isSameIngredient(a, b) {
  return (
    normalizeText(a).localeCompare(normalizeText(b), 'es', {
      sensitivity: 'base',
    }) === 0
  )
}

function shorten(value, max = 32) {
  return value.length > max ? `${value.slice(0, max)}…` : value
}

/**
 * Agrega tokens en orden, normalizando espacios y descartando duplicados.
 * No muta `ingredients`.
 */
export function addIngredients(ingredients, tokens, limits = LIMITS) {
  const next = [...ingredients]
  const added = []
  const errors = []

  for (const token of tokens) {
    const value = normalizeText(token)
    if (value.length === 0) continue

    if (value.length > limits.maxIngredientLength) {
      errors.push(
        `"${shorten(value)}" supera los ${limits.maxIngredientLength} caracteres.`,
      )
      continue
    }

    if (next.length >= limits.maxIngredients) {
      errors.push(`Podés agregar hasta ${limits.maxIngredients} ingredientes.`)
      break
    }

    if (next.some((item) => isSameIngredient(item, value))) {
      errors.push(`"${value}" ya está en la lista.`)
      continue
    }

    next.push(value)
    added.push(value)
  }

  return { ingredients: next, added, errors }
}

export function removeIngredientAt(ingredients, index) {
  return ingredients.filter((_, itemIndex) => itemIndex !== index)
}

export function clampServings(value, limits = LIMITS) {
  if (value === '' || value === null || value === undefined) return null

  const number = Number(value)
  if (!Number.isFinite(number)) return null

  return Math.min(limits.maxServings, Math.max(limits.minServings, Math.round(number)))
}

export function isAllowedTime(value, options = TIME_OPTIONS) {
  return options.includes(Number(value))
}

export function isAllowedDifficulty(value, options = DIFFICULTIES) {
  return options.includes(value)
}
