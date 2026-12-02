import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatHistoryDate,
  formatServings,
  getHistoryPreferencesText,
  getRecipeMeta,
  getResultsStatus,
  groupIngredients,
} from '../src/recipe-view.js'

describe('getResultsStatus', () => {
  it('devuelve idle sin estado, sin recetas o con recetas vacías', () => {
    assert.equal(getResultsStatus(null), 'idle')
    assert.equal(getResultsStatus({}), 'idle')
    assert.equal(getResultsStatus({ recipes: null }), 'idle')
    assert.equal(getResultsStatus({ recipes: [] }), 'idle')
  })

  it('devuelve loading mientras se genera', () => {
    assert.equal(
      getResultsStatus({ isLoading: true, recipes: null, error: '' }),
      'loading',
    )
  })

  it('prioriza loading sobre recetas y errores previos', () => {
    assert.equal(
      getResultsStatus({ isLoading: true, error: 'falló', recipes: [{}] }),
      'loading',
    )
  })

  it('devuelve error cuando hay un mensaje', () => {
    assert.equal(getResultsStatus({ error: 'Sin conexión.' }), 'error')
  })

  it('devuelve success cuando hay recetas', () => {
    assert.equal(getResultsStatus({ recipes: [{}, {}, {}] }), 'success')
  })

  it('devuelve idle si el error está vacío', () => {
    assert.equal(getResultsStatus({ error: '', recipes: null }), 'idle')
  })
})

describe('groupIngredients', () => {
  it('separa disponibles y faltantes conservando el orden', () => {
    const ingredients = [
      { name: 'pollo', quantity: '2', available: true },
      { name: 'limón', quantity: '1', available: false },
      { name: 'arroz', quantity: '1 taza', available: true },
    ]

    const { available, missing } = groupIngredients(ingredients)

    assert.deepEqual(
      available.map((item) => item.name),
      ['pollo', 'arroz'],
    )
    assert.deepEqual(
      missing.map((item) => item.name),
      ['limón'],
    )
  })

  it('admite grupos vacíos', () => {
    assert.deepEqual(groupIngredients([]), { available: [], missing: [] })
  })

  it('trata available=false como faltante', () => {
    const { available, missing } = groupIngredients([
      { name: 'sal', quantity: '1 cdta', available: false },
    ])

    assert.deepEqual(available, [])
    assert.equal(missing.length, 1)
  })
})

describe('formatServings', () => {
  it('pluraliza correctamente', () => {
    assert.equal(formatServings(1), '1 porción')
    assert.equal(formatServings(2), '2 porciones')
    assert.equal(formatServings(8), '8 porciones')
  })
})

describe('getRecipeMeta', () => {
  it('arma los metadatos con etiquetas accesibles', () => {
    const meta = getRecipeMeta({
      time_minutes: 45,
      difficulty: 'Media',
      servings: 4,
    })

    assert.deepEqual(meta, [
      { label: 'Tiempo', value: '45 min' },
      { label: 'Dificultad', value: 'Media' },
      { label: 'Porciones', value: '4 porciones' },
    ])
  })
})

describe('formatHistoryDate', () => {
  it('formatea una fecha ISO válida', () => {
    const formatted = formatHistoryDate('2026-01-02T15:30:00.000Z')

    assert.equal(typeof formatted, 'string')
    assert.match(formatted, /2026/)
  })

  it('devuelve texto vacío para fechas inválidas', () => {
    assert.equal(formatHistoryDate('no-es-fecha'), '')
  })
})

describe('getHistoryPreferencesText', () => {
  it('resume tiempo, porciones, dificultad y restricciones', () => {
    assert.equal(
      getHistoryPreferencesText({
        timeMinutes: 45,
        servings: 4,
        difficulty: 'Media',
        restrictions: ['Sin gluten', 'Sin lactosa'],
      }),
      '45 min · 4 porciones · Media · Sin gluten, Sin lactosa',
    )
  })

  it('omite las restricciones si no hay', () => {
    assert.equal(
      getHistoryPreferencesText({
        timeMinutes: 15,
        servings: 1,
        difficulty: 'Fácil',
        restrictions: [],
      }),
      '15 min · 1 porción · Fácil',
    )
  })
})
