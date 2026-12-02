import './style.css'
import { ApiError, generateRecipes } from './api.js'
import { INITIAL_STATE, LIMITS } from './constants.js'
import { requireElement } from './dom.js'
import { buildRequestPayload } from './payload.js'
import { createStore } from './state.js'
import { createIngredientManager } from './ui/ingredients.js'
import { createPreferences } from './ui/preferences.js'
import { createResults } from './ui/results.js'

const store = createStore(INITIAL_STATE)

const form = requireElement('#recipe-form')
const submitButton = requireElement('#submit-button')
const submitHint = requireElement('#submit-hint')
const formError = requireElement('#form-error')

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

createResults({
  store,
  container: requireElement('#results-content'),
  title: requireElement('#results-title'),
  resetButton: requireElement('#results-reset'),
  emptyTemplate: requireElement('#tpl-empty'),
  skeletonTemplate: requireElement('#tpl-recipe-skeleton'),
  onRetry: () => submitRecipes(),
})

function getSubmitHint(state) {
  if (state.isLoading) {
    return 'Generando recetas…'
  }

  const count = state.ingredients.length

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

function clearFormError() {
  formError.textContent = ''
  formError.hidden = true
}

function showFormError(message) {
  formError.textContent = message
  formError.hidden = false
}

store.subscribe((state) => {
  submitButton.disabled =
    state.isLoading || state.ingredients.length < LIMITS.minIngredients
  submitHint.textContent = getSubmitHint(state)
  form.setAttribute('aria-busy', state.isLoading ? 'true' : 'false')
})

async function submitRecipes() {
  if (store.getState().isLoading) return

  clearFormError()

  const { payload, errors } = buildRequestPayload(store.getState())
  if (errors.length > 0) {
    showFormError(errors[0])
    return
  }

  store.setState({ isLoading: true, error: '', recipes: null })

  try {
    const data = await generateRecipes(payload)
    store.setState({ recipes: data.recipes, isLoading: false })
  } catch (error) {
    store.setState({
      error:
        error instanceof ApiError
          ? error.message
          : 'Ocurrió un error inesperado. Intentá de nuevo.',
      recipes: null,
      isLoading: false,
    })
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  submitRecipes()
})
