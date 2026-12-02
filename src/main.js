import './style.css'
import { ApiError, generateRecipes } from './api.js'
import { INITIAL_STATE, LIMITS } from './constants.js'
import { requireElement } from './dom.js'
import { createHistory, createHistoryEntry } from './history.js'
import { buildRequestPayload } from './payload.js'
import { createStore } from './state.js'
import { createHistoryPanel } from './ui/history.js'
import { createIngredientManager } from './ui/ingredients.js'
import { createPreferences } from './ui/preferences.js'
import { createResults } from './ui/results.js'

function getHistoryNotice(result) {
  if (result.ok) return ''

  switch (result.reason) {
    case 'corrupt':
      return 'El historial guardado estaba dañado y se ignoró.'
    case 'write':
      return 'No se pudo guardar esta consulta en el historial. Las recetas generadas siguen disponibles.'
    case 'unavailable':
      return 'El historial no está disponible en este navegador.'
    case 'invalid':
      return 'No se pudo guardar esta consulta en el historial.'
    default:
      return 'No se pudo leer el historial guardado.'
  }
}

const historyStore = createHistory()
const initialHistory = historyStore.load()

const store = createStore({
  ...INITIAL_STATE,
  history: initialHistory.entries,
  historyError: getHistoryNotice(initialHistory),
})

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
  onReset: () =>
    store.setState({
      recipes: null,
      error: '',
      isLoading: false,
      activeHistoryId: null,
    }),
})

createHistoryPanel({
  store,
  list: requireElement('#history-list'),
  empty: requireElement('#history-empty'),
  notice: requireElement('#history-notice'),
  resultsTitle: requireElement('#results-title'),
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

  store.setState({
    isLoading: true,
    error: '',
    recipes: null,
    activeHistoryId: null,
  })

  try {
    const data = await generateRecipes(payload)

    // Las recetas se muestran aunque falle el historial.
    store.setState({ recipes: data.recipes, isLoading: false })

    try {
      const entry = createHistoryEntry({
        ingredients: payload.ingredients,
        preferences: payload.preferences,
        recipes: data.recipes,
      })
      const saved = historyStore.save(entry)

      store.setState({
        activeHistoryId: entry.id,
        history: saved.entries,
        historyError: getHistoryNotice(saved),
      })
    } catch {
      store.setState({
        historyError:
          'No se pudo guardar esta consulta en el historial. Las recetas generadas siguen disponibles.',
      })
    }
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
