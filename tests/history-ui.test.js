import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  FakeElement,
  findAll,
  getFocusedElement,
  hasClass,
  installFakeDom,
  makeTemplate,
  resetFocus,
} from './helpers/fake-dom.js'

installFakeDom()

const { createStore } = await import('../src/state.js')
const { createResults } = await import('../src/ui/results.js')
const { createHistoryPanel } = await import('../src/ui/history.js')
const { INITIAL_STATE } = await import('../src/constants.js')

function makeRecipe(index) {
  return {
    title: `Receta ${index}`,
    description: `Descripción ${index}`,
    time_minutes: 30,
    difficulty: 'Fácil',
    servings: 2,
    ingredients: [
      { name: `pollo ${index}`, quantity: '2 pechugas', available: true },
      { name: `limón ${index}`, quantity: '1', available: false },
    ],
    steps: ['Paso uno', 'Paso dos'],
    tips: `Tip ${index}`,
  }
}

function makeEntry(index, overrides = {}) {
  return {
    id: `entry-${index}`,
    createdAt: new Date(Date.UTC(2026, 0, index, 12, 0)).toISOString(),
    ingredients: ['pollo', 'arroz', 'tomate'],
    preferences: {
      timeMinutes: 45,
      servings: 4,
      difficulty: 'Media',
      restrictions: ['Sin gluten'],
    },
    recipes: [makeRecipe(1), makeRecipe(2), makeRecipe(3)],
    ...overrides,
  }
}

function setup({
  history = [],
  activeHistoryId = null,
  historyError = '',
} = {}) {
  resetFocus()

  const store = createStore({
    ...INITIAL_STATE,
    ingredients: ['pollo', 'arroz', 'tomate'],
    timeMinutes: 30,
    history,
    activeHistoryId,
    historyError,
  })
  const container = new FakeElement('div')
  const title = new FakeElement('h2')
  const resetButton = new FakeElement('button')

  createResults({
    store,
    container,
    title,
    resetButton,
    emptyTemplate: makeTemplate(new FakeElement('div')),
    skeletonTemplate: makeTemplate(new FakeElement('article')),
    onRetry: () => {},
    onReset: () =>
      store.setState({
        recipes: null,
        error: '',
        isLoading: false,
        activeHistoryId: null,
      }),
  })

  const list = new FakeElement('ul')
  const empty = new FakeElement('p')
  const notice = new FakeElement('p')

  createHistoryPanel({
    store,
    list,
    empty,
    notice,
    resultsTitle: title,
  })

  return {
    store,
    container,
    title,
    resetButton,
    list,
    empty,
    notice,
  }
}

function getHistoryButtons(list) {
  return findAll(list, (node) => node.tagName === 'BUTTON')
}

describe('createHistoryPanel', () => {
  it('muestra el estado vacío cuando no hay consultas', () => {
    const { list, empty } = setup()

    assert.equal(empty.hidden, false)
    assert.equal(list.childNodes.length, 0)
  })

  it('lista las consultas con fecha, ingredientes y preferencias', () => {
    const { list, empty } = setup({
      history: [makeEntry(1), makeEntry(2)],
    })

    assert.equal(empty.hidden, true)
    assert.equal(list.childNodes.length, 2)

    const buttons = getHistoryButtons(list)
    assert.equal(buttons.length, 2)
    assert.match(buttons[0].textContent, /2026/)
    assert.match(buttons[0].textContent, /pollo · arroz · tomate/)
    assert.match(
      buttons[0].textContent,
      /45 min · 4 porciones · Media · Sin gluten/,
    )
  })

  it('muestra el aviso de error sin bloquear la lista', () => {
    const { notice, list } = setup({
      history: [makeEntry(1)],
      historyError: 'No se pudo guardar esta consulta en el historial.',
    })

    assert.equal(notice.hidden, false)
    assert.match(notice.textContent, /No se pudo guardar/)
    assert.equal(list.childNodes.length, 1)
  })

  it('oculta el aviso cuando no hay errores', () => {
    const { store, notice } = setup({
      historyError: 'El historial guardado estaba dañado y se ignoró.',
    })

    assert.equal(notice.hidden, false)

    store.setState({ historyError: '' })

    assert.equal(notice.hidden, true)
    assert.equal(notice.textContent, '')
  })

  it('selecciona una consulta anterior y muestra sus recetas', () => {
    const entry = makeEntry(1)
    const { store, container, title, list } = setup({ history: [entry] })

    getHistoryButtons(list)[0].dispatch('click')

    const state = store.getState()
    assert.equal(state.activeHistoryId, entry.id)
    assert.deepEqual(state.recipes, entry.recipes)
    assert.equal(state.error, '')
    assert.equal(state.isLoading, false)
    assert.equal(getFocusedElement(), title)

    const cards = findAll(
      container,
      (node) => hasClass(node, 'recipe-card'),
    )
    assert.equal(cards.length, 3)
    assert.deepEqual(
      findAll(container, (node) => hasClass(node, 'recipe-card__title')).map(
        (node) => node.textContent,
      ),
      ['Receta 1', 'Receta 2', 'Receta 3'],
    )
  })

  it('conserva los ingredientes y preferencias actuales al seleccionar', () => {
    const entry = makeEntry(1)
    const { store, list } = setup({
      history: [entry],
      activeHistoryId: entry.id,
    })

    getHistoryButtons(list)[0].dispatch('click')

    const state = store.getState()
    assert.deepEqual(state.ingredients, ['pollo', 'arroz', 'tomate'])
    assert.equal(state.timeMinutes, 30)
    assert.equal(state.servings, INITIAL_STATE.servings)
    assert.equal(state.difficulty, INITIAL_STATE.difficulty)
    assert.deepEqual(state.restrictions, INITIAL_STATE.restrictions)
  })

  it('marca la consulta activa con texto y aria-current', () => {
    const entry = makeEntry(1)
    const { list } = setup({
      history: [entry, makeEntry(2)],
      activeHistoryId: entry.id,
    })

    const buttons = getHistoryButtons(list)
    assert.equal(buttons[0].getAttribute('aria-current'), 'true')
    assert.match(buttons[0].textContent, /Seleccionada/)
    assert.equal(buttons[1].getAttribute('aria-current'), null)
    assert.doesNotMatch(buttons[1].textContent, /Seleccionada/)
  })

  it('deshabilita las consultas mientras se genera', () => {
    const { store, list } = setup({
      history: [makeEntry(1), makeEntry(2)],
    })

    store.setState({ isLoading: true })

    for (const button of getHistoryButtons(list)) {
      assert.equal(button.getAttribute('disabled'), '')
    }
  })

  it('Nueva búsqueda limpia la selección pero conserva el historial', () => {
    const entry = makeEntry(1)
    const { store, resetButton, list } = setup({
      history: [entry],
      activeHistoryId: entry.id,
    })

    resetButton.dispatch('click')

    const state = store.getState()
    assert.equal(state.activeHistoryId, null)
    assert.equal(state.recipes, null)
    assert.equal(state.history.length, 1)
    assert.equal(
      getHistoryButtons(list)[0].getAttribute('aria-current'),
      null,
    )
  })
})
