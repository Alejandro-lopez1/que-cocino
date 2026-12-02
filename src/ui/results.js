import { isValidRecipe } from '../api.js'
import { el } from '../dom.js'
import { getResultsStatus } from '../recipe-view.js'
import { createRecipeCard } from './recipe-card.js'

const DEFAULT_ERROR = 'Ocurrió un error inesperado. Intentá de nuevo.'
const INVALID_RESPONSE_ERROR =
  'La respuesta del servicio no tiene el formato esperado. Intentá de nuevo.'

export function createResults({
  store,
  container,
  title,
  resetButton,
  emptyTemplate,
  skeletonTemplate,
  onRetry,
  onReset,
}) {
  let previousStatus = null

  function setBusy(isBusy) {
    container.setAttribute('aria-busy', isBusy ? 'true' : 'false')
  }

  function renderEmpty() {
    container.replaceChildren(emptyTemplate.content.cloneNode(true))
    resetButton.hidden = true
    setBusy(false)
  }

  function renderLoading() {
    const grid = el(
      'div',
      { class: 'results-grid', 'aria-hidden': 'true' },
      Array.from({ length: 3 }, () =>
        skeletonTemplate.content.cloneNode(true),
      ),
    )

    container.replaceChildren(
      grid,
      el('p', { class: 'visually-hidden', role: 'status' }, [
        'Generando recetas…',
      ]),
    )
    resetButton.hidden = true
    setBusy(true)
  }

  function renderError(message) {
    const retryButton = el(
      'button',
      { class: 'button button--primary', type: 'button' },
      ['Reintentar'],
    )
    retryButton.addEventListener('click', () => onRetry())

    container.replaceChildren(
      el('div', { class: 'results-error', role: 'alert' }, [
        el('h3', { class: 'results-error__title' }, [
          'No pudimos generar las recetas',
        ]),
        el('p', { class: 'muted' }, [message || DEFAULT_ERROR]),
        retryButton,
      ]),
    )

    resetButton.hidden = false
    setBusy(false)
    return retryButton
  }

  function renderSuccess(recipes) {
    const validRecipes = recipes.filter(isValidRecipe)

    if (validRecipes.length === 0) {
      return renderError(INVALID_RESPONSE_ERROR)
    }

    container.replaceChildren(
      el('div', { class: 'results-grid' }, validRecipes.map(
        (recipe, index) => createRecipeCard(recipe, index),
      )),
    )
    resetButton.hidden = false
    setBusy(false)
    return null
  }

  function render(state, status) {
    if (status === 'loading') {
      renderLoading()
      return null
    }

    if (status === 'error') {
      return renderError(state.error)
    }

    if (status === 'success') {
      return renderSuccess(state.recipes)
    }

    renderEmpty()
    return null
  }

  resetButton.addEventListener('click', () => {
    if (typeof onReset === 'function') {
      onReset()
      return
    }

    store.setState({ recipes: null, error: '', isLoading: false })
  })

  store.subscribe((state) => {
    const status = getResultsStatus(state)
    const retryButton = render(state, status)

    if (status === previousStatus) return

    if (status === 'success') {
      title.focus()
    } else if (status === 'error') {
      retryButton?.focus()
    } else if (status === 'idle' && previousStatus !== null) {
      title.focus()
    }

    previousStatus = status
  })
}
