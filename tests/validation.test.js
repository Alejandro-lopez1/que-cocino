import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LIMITS } from '../src/constants.js'
import {
  addIngredients,
  clampServings,
  isAllowedDifficulty,
  isAllowedTime,
  isSameIngredient,
  normalizeText,
  parseIngredientList,
  removeIngredientAt,
} from '../src/validation.js'

describe('normalizeText', () => {
  it('colapsa espacios y recorta extremos', () => {
    assert.equal(normalizeText('  pollo   al   horno '), 'pollo al horno')
  })

  it('convierte tabs y saltos de línea en un espacio simple', () => {
    assert.equal(normalizeText('arroz\n\tintegral'), 'arroz integral')
  })

  it('tolera valores nulos', () => {
    assert.equal(normalizeText(null), '')
    assert.equal(normalizeText(undefined), '')
  })
})

describe('parseIngredientList', () => {
  it('separa por comas, saltos de línea y punto y coma', () => {
    assert.deepEqual(parseIngredientList('pollo, arroz\n tomate;sal'), [
      'pollo',
      'arroz',
      'tomate',
      'sal',
    ])
  })

  it('descarta separadores vacíos', () => {
    assert.deepEqual(parseIngredientList(' , ; \n '), [])
  })

  it('normaliza cada token', () => {
    assert.deepEqual(parseIngredientList('  pan   integral , queso '), [
      'pan integral',
      'queso',
    ])
  })
})

describe('isSameIngredient', () => {
  it('ignora mayúsculas y acentos', () => {
    assert.equal(isSameIngredient('Pollo', 'pollo'), true)
    assert.equal(isSameIngredient('Limón', 'limon'), true)
  })

  it('distingue ingredientes diferentes', () => {
    assert.equal(isSameIngredient('pollo', 'arroz'), false)
  })
})

describe('addIngredients', () => {
  it('agrega ingredientes en orden', () => {
    const result = addIngredients(['pollo'], ['arroz', 'tomate'])

    assert.deepEqual(result.ingredients, ['pollo', 'arroz', 'tomate'])
    assert.deepEqual(result.added, ['arroz', 'tomate'])
    assert.deepEqual(result.errors, [])
  })

  it('no muta la lista original', () => {
    const original = ['pollo']
    addIngredients(original, ['arroz'])

    assert.deepEqual(original, ['pollo'])
  })

  it('normaliza espacios antes de comparar', () => {
    const result = addIngredients([], ['  pan   integral '])

    assert.deepEqual(result.ingredients, ['pan integral'])
  })

  it('evita duplicados sin distinguir mayúsculas ni acentos', () => {
    const result = addIngredients(['Pollo'], ['pollo', 'POLLO', 'Limón', 'limon'])

    assert.deepEqual(result.ingredients, ['Pollo', 'Limón'])
    assert.deepEqual(result.added, ['Limón'])
    assert.equal(result.errors.length, 3)
  })

  it('omite tokens vacíos', () => {
    const result = addIngredients([], ['', '   ', 'sal'])

    assert.deepEqual(result.ingredients, ['sal'])
    assert.deepEqual(result.errors, [])
  })

  it(`rechaza ingredientes de más de ${LIMITS.maxIngredientLength} caracteres`, () => {
    const longName = 'a'.repeat(LIMITS.maxIngredientLength + 1)
    const result = addIngredients(['sal'], [longName])

    assert.deepEqual(result.ingredients, ['sal'])
    assert.deepEqual(result.added, [])
    assert.equal(result.errors.length, 1)
    assert.match(result.errors[0], /supera los 60 caracteres/)
  })

  it('acepta un ingrediente de exactamente 60 caracteres', () => {
    const name = 'a'.repeat(LIMITS.maxIngredientLength)
    const result = addIngredients([], [name])

    assert.deepEqual(result.added, [name])
    assert.deepEqual(result.errors, [])
  })

  it(`limita la lista a ${LIMITS.maxIngredients} ingredientes`, () => {
    const tokens = Array.from(
      { length: LIMITS.maxIngredients + 2 },
      (_, index) => `ingrediente ${index + 1}`,
    )
    const result = addIngredients([], tokens)

    assert.equal(result.ingredients.length, LIMITS.maxIngredients)
    assert.equal(result.added.length, LIMITS.maxIngredients)
    assert.equal(result.errors.length, 1)
  })

  it('no agrega nada si la lista ya está completa', () => {
    const full = Array.from(
      { length: LIMITS.maxIngredients },
      (_, index) => `ingrediente ${index + 1}`,
    )
    const result = addIngredients(full, ['nuevo'])

    assert.equal(result.ingredients.length, LIMITS.maxIngredients)
    assert.deepEqual(result.added, [])
    assert.equal(result.errors.length, 1)
  })
})

describe('removeIngredientAt', () => {
  it('elimina el índice indicado sin mutar la lista', () => {
    const original = ['pollo', 'arroz', 'tomate']
    const result = removeIngredientAt(original, 1)

    assert.deepEqual(result, ['pollo', 'tomate'])
    assert.deepEqual(original, ['pollo', 'arroz', 'tomate'])
  })

  it('ignora índices fuera de rango', () => {
    assert.deepEqual(removeIngredientAt(['sal'], 5), ['sal'])
  })
})

describe('clampServings', () => {
  it('mantiene valores dentro del rango', () => {
    assert.equal(clampServings(1), 1)
    assert.equal(clampServings(8), 8)
    assert.equal(clampServings('3'), 3)
  })

  it('ajusta valores fuera del rango', () => {
    assert.equal(clampServings(0), LIMITS.minServings)
    assert.equal(clampServings(99), LIMITS.maxServings)
    assert.equal(clampServings(-7), LIMITS.minServings)
  })

  it('redondea decimales', () => {
    assert.equal(clampServings(4.6), 5)
  })

  it('rechaza valores no numéricos o vacíos', () => {
    assert.equal(clampServings(''), null)
    assert.equal(clampServings(null), null)
    assert.equal(clampServings(undefined), null)
    assert.equal(clampServings('abc'), null)
    assert.equal(clampServings(Number.NaN), null)
  })
})

describe('isAllowedTime', () => {
  it('acepta las opciones del selector', () => {
    for (const option of [15, 30, 45, 60]) {
      assert.equal(isAllowedTime(option), true)
      assert.equal(isAllowedTime(String(option)), true)
    }
  })

  it('rechaza valores fuera del selector', () => {
    assert.equal(isAllowedTime(20), false)
    assert.equal(isAllowedTime(undefined), false)
    assert.equal(isAllowedTime(''), false)
  })
})

describe('isAllowedDifficulty', () => {
  it('acepta las dificultades admitidas', () => {
    assert.equal(isAllowedDifficulty('Fácil'), true)
    assert.equal(isAllowedDifficulty('Media'), true)
    assert.equal(isAllowedDifficulty('Difícil'), true)
  })

  it('rechaza variantes o valores desconocidos', () => {
    assert.equal(isAllowedDifficulty('facil'), false)
    assert.equal(isAllowedDifficulty(''), false)
    assert.equal(isAllowedDifficulty(undefined), false)
  })
})
