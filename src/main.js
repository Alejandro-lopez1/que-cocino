import './style.css'
import { INITIAL_STATE, LIMITS } from './constants.js'
import { requireElement } from './dom.js'
import { createStore } from './state.js'
import { createIngredientManager } from './ui/ingredients.js'
import { createPreferences } from './ui/preferences.js'

const store = createStore(INITIAL_STATE)

const form = requireElement('#recipe-form')
const submitButton = requireElement('#submit-button')
const submitHint = requireElement('#submit-hint')

createIngredientManager({
  store,
  input: requireElement('#ingredient-input'),
  addButton: requireElement('#ingredient-add'),
  chips: requireElement('#ingredient-chips'),
  count: requireElement('#ingredient-count'),
  error: requireElement('#ingredient-error'),
})

createPreferences({
  store,
  form,
  servingsInput: requireElement('#servings'),
  servingsDecrease: requireElement('#servings-decrease'),
  servingsIncrease: requireElement('#servings-increase'),
  customInput: requireElement('#restriction-custom'),
})

function getSubmitHint(count) {
  if (count >= LIMITS.minIngredients) {
    return 'La generación puede tardar unos segundos.'
  }

  if (count === 0) {
    return `Agregá al menos ${LIMITS.minIngredients} ingredientes para continuar.`
  }

  const missing = LIMITS.minIngredients - count
  const plural = missing === 1 ? 'ingrediente' : 'ingredientes'
  return `Faltan ${missing} ${plural} para generar recetas.`
}

store.subscribe((state) => {
  submitButton.disabled = state.ingredients.length < LIMITS.minIngredients
  submitHint.textContent = getSubmitHint(state.ingredients.length)
})

form.addEventListener('submit', (event) => {
  event.preventDefault()
  // La integración con Supabase se habilita en la etapa 3.
})
