import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

// Fake DOM mínimo: permite verificar la construcción de nodos de la vista sin
// instalar dependencias. No emula CSS ni eventos reales del navegador.
class FakeNode {
  constructor() {
    this.childNodes = []
  }

  append(...children) {
    for (const child of children) {
      if (child instanceof FakeFragment) {
        this.append(...[...child.childNodes])
      } else {
        this.childNodes.push(child)
      }
    }
  }

  replaceChildren(...children) {
    this.childNodes = []
    this.append(...children)
  }

  get textContent() {
    return this.childNodes.map((child) => child.textContent).join('')
  }

  set textContent(value) {
    this.childNodes = []
    if (String(value).length > 0) {
      this.append(new FakeText(String(value)))
    }
  }
}

class FakeText extends FakeNode {
  constructor(data) {
    super()
    this.data = String(data)
  }

  get textContent() {
    return this.data
  }

  set textContent(value) {
    this.data = String(value)
  }

  cloneNode() {
    return new FakeText(this.data)
  }
}

class FakeElement extends FakeNode {
  constructor(tagName) {
    super()
    this.tagName = tagName.toUpperCase()
    this.className = ''
    this.attributes = {}
    this.dataset = {}
    this.listeners = {}
    this.hidden = false
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value)
  }

  getAttribute(name) {
    return this.attributes[name] ?? null
  }

  addEventListener(type, handler) {
    this.listeners[type] ??= []
    this.listeners[type].push(handler)
  }

  dispatch(type) {
    for (const handler of this.listeners[type] ?? []) {
      handler({ type })
    }
  }

  focus() {
    focusedElement = this
  }

  cloneNode(deep = false) {
    const clone = new FakeElement(this.tagName)
    clone.className = this.className
    clone.attributes = { ...this.attributes }
    clone.dataset = { ...this.dataset }
    clone.hidden = this.hidden
    if (deep) {
      clone.append(...this.childNodes.map((child) => child.cloneNode(true)))
    }
    return clone
  }
}

class FakeFragment extends FakeNode {
  cloneNode(deep = false) {
    const clone = new FakeFragment()
    if (deep) {
      clone.append(...this.childNodes.map((child) => child.cloneNode(true)))
    }
    return clone
  }
}

let focusedElement = null

globalThis.Node = FakeNode
globalThis.document = {
  createElement: (tagName) => new FakeElement(tagName),
  createTextNode: (data) => new FakeText(data),
}

const { createStore } = await import('../src/state.js')
const { createResults } = await import('../src/ui/results.js')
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

function walk(node, visit) {
  visit(node)
  for (const child of node.childNodes ?? []) {
    walk(child, visit)
  }
}

function findAll(root, predicate) {
  const found = []
  walk(root, (node) => {
    if (predicate(node)) found.push(node)
  })
  return found
}

function hasClass(node, name) {
  return (
    typeof node.className === 'string' &&
    node.className.split(/\s+/).includes(name)
  )
}

function makeTemplate(node) {
  const content = new FakeFragment()
  content.append(node)
  return { content }
}

function setup() {
  focusedElement = null

  const store = createStore({
    ...INITIAL_STATE,
    ingredients: ['pollo', 'arroz', 'tomate'],
    timeMinutes: 45,
  })
  const container = new FakeElement('div')
  const title = new FakeElement('h2')
  const resetButton = new FakeElement('button')
  let retryCalls = 0

  createResults({
    store,
    container,
    title,
    resetButton,
    emptyTemplate: makeTemplate(
      (() => {
        const empty = new FakeElement('div')
        empty.className = 'empty-state'
        return empty
      })(),
    ),
    skeletonTemplate: makeTemplate(
      (() => {
        const skeleton = new FakeElement('article')
        skeleton.className = 'recipe-card recipe-card--skeleton'
        return skeleton
      })(),
    ),
    onRetry: () => {
      retryCalls += 1
    },
  })

  return {
    store,
    container,
    title,
    resetButton,
    getRetryCalls: () => retryCalls,
  }
}

describe('createResults: estados de la vista', () => {
  it('renderiza el estado vacío inicial sin mover el foco', () => {
    const { container, resetButton } = setup()

    assert.equal(hasClass(container.childNodes[0], 'empty-state'), true)
    assert.equal(resetButton.hidden, true)
    assert.equal(container.attributes['aria-busy'], 'false')
    assert.equal(focusedElement, null)
  })

  it('renderiza tres skeletons y aria-busy durante la carga', () => {
    const { store, container, resetButton } = setup()

    store.setState({ isLoading: true })

    const grid = container.childNodes[0]
    assert.equal(hasClass(grid, 'results-grid'), true)
    assert.equal(grid.childNodes.length, 3)
    for (const skeleton of grid.childNodes) {
      assert.equal(hasClass(skeleton, 'recipe-card--skeleton'), true)
    }
    assert.equal(container.attributes['aria-busy'], 'true')
    assert.equal(resetButton.hidden, true)

    const status = findAll(
      container,
      (node) => node.attributes?.role === 'status',
    )[0]
    assert.equal(status.textContent, 'Generando recetas…')
  })

  it('renderiza error con alerta, mensaje y botón de reintento', () => {
    const { store, container, getRetryCalls, resetButton } = setup()

    store.setState({ error: 'No pudimos conectarnos con el servicio.' })

    const alert = findAll(
      container,
      (node) => node.attributes?.role === 'alert',
    )[0]
    assert.ok(alert)
    assert.match(alert.textContent, /No pudimos generar las recetas/)
    assert.match(alert.textContent, /No pudimos conectarnos/)

    const retry = findAll(
      container,
      (node) => node.tagName === 'BUTTON',
    )[0]
    assert.equal(retry.textContent, 'Reintentar')
    assert.equal(focusedElement, retry)
    assert.equal(resetButton.hidden, false)

    retry.dispatch('click')
    assert.equal(getRetryCalls(), 1)
  })

  it('renderiza tres tarjetas con ingredientes, pasos y consejos', () => {
    const { store, container, title, resetButton } = setup()
    const recipes = [makeRecipe(1), makeRecipe(2), makeRecipe(3)]

    store.setState({ recipes })

    assert.equal(focusedElement, title)
    assert.equal(resetButton.hidden, false)

    const cards = findAll(
      container,
      (node) => hasClass(node, 'recipe-card'),
    )
    assert.equal(cards.length, 3)

    const titles = findAll(
      container,
      (node) => hasClass(node, 'recipe-card__title'),
    ).map((node) => node.textContent)
    assert.deepEqual(titles, ['Receta 1', 'Receta 2', 'Receta 3'])

    for (const card of cards) {
      assert.equal(
        findAll(card, (node) => hasClass(node, 'ingredient-group--available'))
          .length,
        1,
      )
      assert.equal(
        findAll(card, (node) => hasClass(node, 'ingredient-group--missing'))
          .length,
        1,
      )
      assert.match(card.textContent, /Tenés/)
      assert.match(card.textContent, /Te falta/)
      assert.match(card.textContent, /2 pechugas/)
      assert.equal(
        findAll(card, (node) => hasClass(node, 'recipe-steps'))[0].childNodes
          .length,
        2,
      )
      assert.equal(
        findAll(card, (node) => hasClass(node, 'recipe-card__section--tip'))
          .length,
        1,
      )
    }

    const meta = findAll(
      cards[0],
      (node) => hasClass(node, 'recipe-card__meta-item'),
    ).map((node) => node.textContent)
    assert.deepEqual(meta, ['Tiempo: 30 min', 'Dificultad: Fácil', 'Porciones: 2 porciones'])
  })

  it('Nueva búsqueda limpia resultados y conserva ingredientes y preferencias', () => {
    const { store, container, title, resetButton } = setup()

    store.setState({ recipes: [makeRecipe(1), makeRecipe(2), makeRecipe(3)] })
    resetButton.dispatch('click')

    const state = store.getState()
    assert.equal(state.recipes, null)
    assert.equal(state.error, '')
    assert.equal(state.isLoading, false)
    assert.deepEqual(state.ingredients, ['pollo', 'arroz', 'tomate'])
    assert.equal(state.timeMinutes, 45)
    assert.equal(hasClass(container.childNodes[0], 'empty-state'), true)
    assert.equal(focusedElement, title)
  })
})
