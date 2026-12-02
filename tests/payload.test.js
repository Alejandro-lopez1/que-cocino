import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { INITIAL_STATE, LIMITS } from '../src/constants.js'
import { buildRequestPayload } from '../src/payload.js'

function makeState(overrides = {}) {
  return {
    ...INITIAL_STATE,
    ingredients: ['pollo', 'arroz', 'tomate'],
    ...overrides,
  }
}

describe('buildRequestPayload', () => {
  it('arma el contrato exacto que espera la Edge Function', () => {
    const { payload, errors } = buildRequestPayload(makeState())

    assert.deepEqual(errors, [])
    assert.deepEqual(payload, {
      ingredients: ['pollo', 'arroz', 'tomate'],
      preferences: {
        timeMinutes: 30,
        servings: 2,
        difficulty: 'Fácil',
        restrictions: [],
      },
    })
  })

  it('conserva los nombres de los campos del backend', () => {
    const { payload } = buildRequestPayload(makeState())

    assert.deepEqual(Object.keys(payload), ['ingredients', 'preferences'])
    assert.deepEqual(Object.keys(payload.preferences), [
      'timeMinutes',
      'servings',
      'difficulty',
      'restrictions',
    ])
  })

  it('normaliza espacios en ingredientes y restricciones', () => {
    const { payload, errors } = buildRequestPayload(
      makeState({
        ingredients: ['  pollo  ', 'arroz', ' tomate'],
        restrictions: [' Sin gluten '],
      }),
    )

    assert.deepEqual(errors, [])
    assert.deepEqual(payload.ingredients, ['pollo', 'arroz', 'tomate'])
    assert.deepEqual(payload.preferences.restrictions, ['Sin gluten'])
  })

  it('agrega la restricción personalizada al final', () => {
    const { payload, errors } = buildRequestPayload(
      makeState({
        restrictions: ['Sin gluten'],
        customRestriction: '  sin   picante ',
      }),
    )

    assert.deepEqual(errors, [])
    assert.deepEqual(payload.preferences.restrictions, [
      'Sin gluten',
      'sin picante',
    ])
  })

  it('omite una restricción personalizada vacía', () => {
    const { payload } = buildRequestPayload(
      makeState({ customRestriction: '   ' }),
    )

    assert.deepEqual(payload.preferences.restrictions, [])
  })

  it('evita duplicar la restricción personalizada', () => {
    const { payload } = buildRequestPayload(
      makeState({
        restrictions: ['Sin gluten'],
        customRestriction: 'SIN GLUTEN',
      }),
    )

    assert.deepEqual(payload.preferences.restrictions, ['Sin gluten'])
  })

  it('valida el mínimo de ingredientes sin lanzar excepciones', () => {
    const { errors } = buildRequestPayload(
      makeState({ ingredients: ['pollo', 'arroz'] }),
    )

    assert.equal(errors.length, 1)
    assert.match(errors[0], /al menos 3 ingredientes/)
  })

  it('valida el máximo de ingredientes', () => {
    const { errors } = buildRequestPayload(
      makeState({
        ingredients: Array.from({ length: 11 }, (_, i) => `ingrediente ${i}`),
      }),
    )

    assert.equal(errors.length, 1)
    assert.match(errors[0], /hasta 10 ingredientes/)
  })

  it('valida la longitud de cada ingrediente', () => {
    const longName = 'a'.repeat(LIMITS.maxIngredientLength + 1)
    const { errors } = buildRequestPayload(
      makeState({ ingredients: ['pollo', 'arroz', longName] }),
    )

    assert.equal(errors.length, 1)
    assert.match(errors[0], /60 caracteres/)
  })

  it('valida el tiempo permitido', () => {
    const { errors } = buildRequestPayload(makeState({ timeMinutes: 20 }))

    assert.equal(errors.length, 1)
    assert.match(errors[0], /tiempo válido/)
  })

  it('valida las porciones entre 1 y 8', () => {
    assert.match(
      buildRequestPayload(makeState({ servings: 0 })).errors[0],
      /porciones/,
    )
    assert.match(
      buildRequestPayload(makeState({ servings: 9 })).errors[0],
      /porciones/,
    )
    assert.match(
      buildRequestPayload(makeState({ servings: 2.5 })).errors[0],
      /porciones/,
    )
  })

  it('valida la dificultad permitida', () => {
    const { errors } = buildRequestPayload(makeState({ difficulty: 'facil' }))

    assert.equal(errors.length, 1)
    assert.match(errors[0], /dificultad válida/)
  })

  it('valida la longitud de la restricción personalizada', () => {
    const { errors } = buildRequestPayload(
      makeState({ customRestriction: 'a'.repeat(61) }),
    )

    assert.equal(errors.length, 1)
    assert.match(errors[0], /restricción personalizada/)
  })

  it('limita las restricciones a 10 y reporta el exceso', () => {
    const restrictions = Array.from(
      { length: 11 },
      (_, index) => `restricción ${index}`,
    )
    const { payload, errors } = buildRequestPayload(makeState({ restrictions }))

    assert.equal(errors.length, 1)
    assert.match(errors[0], /hasta 10 restricciones/)
    assert.equal(
      payload.preferences.restrictions.length,
      LIMITS.maxRestrictions,
    )
  })

  it('no muta el estado recibido', () => {
    const ingredients = ['pollo', 'arroz', 'tomate']
    const restrictions = ['Sin gluten']
    const state = makeState({ ingredients, restrictions })

    buildRequestPayload(state)

    assert.deepEqual(ingredients, ['pollo', 'arroz', 'tomate'])
    assert.deepEqual(restrictions, ['Sin gluten'])
    assert.deepEqual(state.ingredients, ['pollo', 'arroz', 'tomate'])
  })
})
