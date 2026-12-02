import { LIMITS } from '../constants.js'
import { el } from '../dom.js'
import {
  addIngredients,
  normalizeText,
  parseIngredientList,
  removeIngredientAt,
} from '../validation.js'

export function createIngredientManager({
  store,
  input,
  addButton,
  chips,
  count,
  error,
}) {
  function setError(message) {
    error.textContent = message
    error.hidden = message.length === 0

    if (message) {
      input.setAttribute('aria-invalid', 'true')
    } else {
      input.removeAttribute('aria-invalid')
    }
  }

  function addTokens(tokens) {
    const { ingredients, added, errors } = addIngredients(
      store.getState().ingredients,
      tokens,
    )

    if (added.length > 0) {
      store.setState({ ingredients })
    }

    setError(errors[0] ?? '')
    return added.length > 0
  }

  function commitInput() {
    const tokens = parseIngredientList(input.value)
    if (tokens.length === 0) {
      setError('')
      return
    }

    if (addTokens(tokens)) {
      input.value = ''
    }
  }

  function render(state) {
    chips.replaceChildren(
      ...state.ingredients.map((name, index) => {
        const removeButton = el(
          'button',
          {
            class: 'chip__remove',
            type: 'button',
            'aria-label': `Quitar ${name}`,
            dataset: { index },
          },
          ['×'],
        )

        return el('li', { class: 'chip' }, [
          el('span', { class: 'chip__text' }, [name]),
          removeButton,
        ])
      }),
    )

    count.textContent = `${state.ingredients.length}/${LIMITS.maxIngredients}`
    addButton.disabled = state.ingredients.length >= LIMITS.maxIngredients
  }

  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ',') return

    event.preventDefault()
    commitInput()
  })

  // Cubre comas tipeadas en teclados móviles y texto soltado sin evento paste.
  input.addEventListener('input', () => {
    setError('')
    if (!input.value.includes(',')) return

    const segments = input.value.split(',')
    const remainder = segments.pop() ?? ''
    const tokens = segments.map(normalizeText).filter(Boolean)

    if (tokens.length > 0) {
      addTokens(tokens)
    }

    input.value = remainder.trimStart()
  })

  // Permite pegar listas separadas por comas, puntos y coma o saltos de línea.
  input.addEventListener('paste', (event) => {
    const text = event.clipboardData?.getData('text') ?? ''
    if (!/[,\n;]/.test(text)) return

    event.preventDefault()

    const prefix = input.value.trim()
    const combined = prefix ? `${prefix},${text}` : text
    addTokens(parseIngredientList(combined))
    input.value = ''
  })

  addButton.addEventListener('click', () => {
    commitInput()
    input.focus()
  })

  chips.addEventListener('click', (event) => {
    const button =
      event.target instanceof Element
        ? event.target.closest('.chip__remove')
        : null
    if (!button) return

    const index = Number(button.dataset.index)
    if (!Number.isInteger(index)) return

    store.setState({
      ingredients: removeIngredientAt(store.getState().ingredients, index),
    })
    setError('')
    input.focus()
  })

  store.subscribe(render)
}
