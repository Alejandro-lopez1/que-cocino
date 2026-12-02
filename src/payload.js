import { LIMITS } from './constants.js'
import {
  isAllowedDifficulty,
  isAllowedTime,
  isSameIngredient,
  normalizeText,
} from './validation.js'

/**
 * Arma el cuerpo que espera la Edge Function y valida los datos antes del
 * request. Devuelve los errores en lugar de lanzar excepciones.
 */
export function buildRequestPayload(state) {
  const ingredients = (
    Array.isArray(state?.ingredients) ? state.ingredients : []
  )
    .map(normalizeText)
    .filter(Boolean)

  const errors = []

  if (ingredients.length < LIMITS.minIngredients) {
    errors.push(`Agregá al menos ${LIMITS.minIngredients} ingredientes.`)
  }

  if (ingredients.length > LIMITS.maxIngredients) {
    errors.push(`Podés usar hasta ${LIMITS.maxIngredients} ingredientes.`)
  }

  if (ingredients.some((item) => item.length > LIMITS.maxIngredientLength)) {
    errors.push(
      `Cada ingrediente admite hasta ${LIMITS.maxIngredientLength} caracteres.`,
    )
  }

  const timeMinutes = Number(state?.timeMinutes)
  if (!isAllowedTime(timeMinutes)) {
    errors.push('Elegí un tiempo válido: 15, 30, 45 o 60 minutos.')
  }

  const servings = Number(state?.servings)
  if (
    !Number.isInteger(servings) ||
    servings < LIMITS.minServings ||
    servings > LIMITS.maxServings
  ) {
    errors.push(
      `Las porciones deben estar entre ${LIMITS.minServings} y ${LIMITS.maxServings}.`,
    )
  }

  const difficulty = state?.difficulty
  if (!isAllowedDifficulty(difficulty)) {
    errors.push('Elegí una dificultad válida: Fácil, Media o Difícil.')
  }

  const restrictions = (
    Array.isArray(state?.restrictions) ? state.restrictions : []
  )
    .map(normalizeText)
    .filter(Boolean)

  const customRestriction = normalizeText(state?.customRestriction)

  if (customRestriction.length > LIMITS.maxIngredientLength) {
    errors.push(
      `La restricción personalizada admite hasta ${LIMITS.maxIngredientLength} caracteres.`,
    )
  }

  if (
    customRestriction &&
    !restrictions.some((item) => isSameIngredient(item, customRestriction))
  ) {
    restrictions.push(customRestriction)
  }

  if (restrictions.length > LIMITS.maxRestrictions) {
    errors.push(
      `Podés indicar hasta ${LIMITS.maxRestrictions} restricciones.`,
    )
  }

  return {
    payload: {
      ingredients,
      preferences: {
        timeMinutes,
        servings,
        difficulty,
        restrictions: restrictions.slice(0, LIMITS.maxRestrictions),
      },
    },
    errors,
  }
}
