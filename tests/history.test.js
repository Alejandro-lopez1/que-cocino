import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createHistory,
  createHistoryEntry,
  HISTORY_KEY,
  HISTORY_LIMIT,
  isValidHistoryEntry,
} from '../src/history.js'

function makeRecipe(index = 1) {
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

function makeEntry(options = {}, overrides = {}) {
  return createHistoryEntry(
    {
      ingredients: ['pollo', 'arroz', 'tomate'],
      preferences: {
        timeMinutes: 30,
        servings: 2,
        difficulty: 'Fácil',
        restrictions: ['Sin gluten'],
      },
      recipes: [makeRecipe(1), makeRecipe(2), makeRecipe(3)],
      ...overrides,
    },
    options,
  )
}

function createMemoryStorage(initial = {}) {
  const items = new Map(Object.entries(initial))

  return {
    getItem(key) {
      return items.has(key) ? items.get(key) : null
    },
    setItem(key, value) {
      items.set(key, String(value))
    },
    removeItem(key) {
      items.delete(key)
    },
    has(key) {
      return items.has(key)
    },
  }
}

describe('createHistoryEntry', () => {
  it('registra id, fecha, ingredientes, preferencias y recetas', () => {
    const entry = makeEntry(
      {
        id: 'entry-1',
        now: '2026-01-02T15:30:00.000Z',
      },
      {
        ingredients: ['pollo', 'arroz', 'tomate'],
      },
    )

    assert.equal(entry.id, 'entry-1')
    assert.equal(entry.createdAt, '2026-01-02T15:30:00.000Z')
    assert.deepEqual(entry.ingredients, ['pollo', 'arroz', 'tomate'])
    assert.deepEqual(entry.preferences, {
      timeMinutes: 30,
      servings: 2,
      difficulty: 'Fácil',
      restrictions: ['Sin gluten'],
    })
    assert.equal(entry.recipes.length, 3)
    assert.equal(entry.recipes[0].title, 'Receta 1')
  })

  it('genera un id y una fecha válidos cuando no se inyectan', () => {
    const entry = makeEntry()

    assert.match(entry.id, /^[0-9a-f-]{36}$|^hist-/)
    assert.equal(Number.isNaN(Date.parse(entry.createdAt)), false)
  })

  it('copia los arreglos para no mutar la entrada original', () => {
    const ingredients = ['pollo', 'arroz', 'tomate']
    const restrictions = ['Sin gluten']
    const recipes = [makeRecipe(1), makeRecipe(2), makeRecipe(3)]

    const entry = createHistoryEntry({
      ingredients,
      preferences: {
        timeMinutes: 30,
        servings: 2,
        difficulty: 'Fácil',
        restrictions,
      },
      recipes,
    })

    ingredients.push('sal')
    restrictions.push('Sin lactosa')
    recipes.pop()

    assert.deepEqual(entry.ingredients, ['pollo', 'arroz', 'tomate'])
    assert.deepEqual(entry.preferences.restrictions, ['Sin gluten'])
    assert.equal(entry.recipes.length, 3)
  })
})

describe('createHistory: persistencia', () => {
  it('guarda y recupera una consulta', () => {
    const storage = createMemoryStorage()
    const history = createHistory(storage)
    const entry = makeEntry(
      { id: 'entry-1', now: '2026-01-02T15:30:00.000Z' },
    )

    const saved = history.save(entry)
    const loaded = history.load()

    assert.equal(saved.ok, true)
    assert.equal(saved.entries.length, 1)
    assert.equal(loaded.ok, true)
    assert.deepEqual(loaded.entries, [entry])
    assert.equal(storage.has(HISTORY_KEY), true)
  })

  it('recupera los datos ya guardados al crear el cliente', () => {
    const entry = makeEntry({ id: 'entry-1' })
    const storage = createMemoryStorage({
      [HISTORY_KEY]: JSON.stringify([entry]),
    })

    const loaded = createHistory(storage).load()

    assert.equal(loaded.ok, true)
    assert.equal(loaded.entries.length, 1)
    assert.equal(loaded.entries[0].id, 'entry-1')
  })

  it('ordena por fecha descendente y conserva las últimas 30', () => {
    const storage = createMemoryStorage()
    const history = createHistory(storage)

    for (let index = 0; index < 35; index += 1) {
      history.save(
        makeEntry({
          id: `entry-${index}`,
          now: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
        }),
      )
    }

    const loaded = history.load()

    assert.equal(loaded.entries.length, HISTORY_LIMIT)
    assert.equal(loaded.entries[0].id, 'entry-34')
    assert.equal(loaded.entries.at(-1).id, 'entry-5')
    assert.equal(
      loaded.entries.some((entry) => entry.id === 'entry-4'),
      false,
    )
  })

  it('recorta a 30 entradas aunque el almacenamiento tenga más', () => {
    const entries = Array.from({ length: 34 }, (_, index) =>
      makeEntry({
        id: `entry-${index}`,
        now: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
      }),
    )
    const storage = createMemoryStorage({
      [HISTORY_KEY]: JSON.stringify(entries),
    })

    const loaded = createHistory(storage).load()

    assert.equal(loaded.entries.length, HISTORY_LIMIT)
    assert.equal(loaded.entries[0].id, 'entry-33')
  })

  it('no duplica una entrada con el mismo id', () => {
    const storage = createMemoryStorage()
    const history = createHistory(storage)
    const first = makeEntry({ id: 'same-id', now: '2026-01-01T10:00:00.000Z' })
    const updated = makeEntry(
      { id: 'same-id', now: '2026-01-01T11:00:00.000Z' },
      { recipes: [makeRecipe(9), makeRecipe(8), makeRecipe(7)] },
    )

    history.save(first)
    history.save(updated)
    const loaded = history.load()

    assert.equal(loaded.entries.length, 1)
    assert.equal(loaded.entries[0].createdAt, updated.createdAt)
    assert.equal(loaded.entries[0].recipes[0].title, 'Receta 9')
  })

  it('mantiene las recetas generadas disponibles al guardar', () => {
    const storage = createMemoryStorage()
    const history = createHistory(storage)
    const entry = makeEntry({ id: 'entry-1' })

    const saved = history.save(entry)

    assert.deepEqual(saved.entries[0].recipes, entry.recipes)
    assert.deepEqual(history.load().entries[0].recipes, entry.recipes)
  })
})

describe('createHistory: datos corruptos y errores', () => {
  it('ignora un JSON inválido', () => {
    const storage = createMemoryStorage({
      [HISTORY_KEY]: '{esto no es json',
    })

    const loaded = createHistory(storage).load()

    assert.deepEqual(loaded.entries, [])
    assert.equal(loaded.ok, false)
    assert.equal(loaded.reason, 'corrupt')
  })

  it('ignora un JSON que no es un arreglo', () => {
    const storage = createMemoryStorage({
      [HISTORY_KEY]: JSON.stringify({ entries: [] }),
    })

    const loaded = createHistory(storage).load()

    assert.deepEqual(loaded.entries, [])
    assert.equal(loaded.reason, 'corrupt')
  })

  it('descarta entradas inválidas y conserva las válidas', () => {
    const valid = makeEntry({ id: 'valid' })
    const storage = createMemoryStorage({
      [HISTORY_KEY]: JSON.stringify([
        { id: 'rota' },
        valid,
        { ...valid, id: 'sin-recetas', recipes: [] },
      ]),
    })

    const loaded = createHistory(storage).load()

    assert.equal(loaded.ok, true)
    assert.equal(loaded.entries.length, 1)
    assert.equal(loaded.entries[0].id, 'valid')
  })

  it('reporta corrupción si ninguna entrada es válida', () => {
    const storage = createMemoryStorage({
      [HISTORY_KEY]: JSON.stringify([{ id: 'rota' }, null, 'texto']),
    })

    const loaded = createHistory(storage).load()

    assert.deepEqual(loaded.entries, [])
    assert.equal(loaded.ok, false)
    assert.equal(loaded.reason, 'corrupt')
  })

  it('maneja un error de lectura sin lanzar', () => {
    const storage = {
      getItem() {
        throw new Error('SecurityError')
      },
      setItem() {},
    }

    const loaded = createHistory(storage).load()

    assert.deepEqual(loaded.entries, [])
    assert.equal(loaded.ok, false)
    assert.equal(loaded.reason, 'read')
  })

  it('maneja un error de escritura y devuelve las entradas en memoria', () => {
    const storage = createMemoryStorage()
    storage.setItem = () => {
      throw new Error('QuotaExceededError')
    }

    const history = createHistory(storage)
    const entry = makeEntry({ id: 'entry-1' })
    const saved = history.save(entry)

    assert.equal(saved.ok, false)
    assert.equal(saved.reason, 'write')
    assert.equal(saved.entries.length, 1)
    assert.deepEqual(saved.entries[0].recipes, entry.recipes)
  })

  it('funciona sin localStorage disponible', () => {
    const history = createHistory(null)
    const entry = makeEntry({ id: 'entry-1' })

    const loaded = history.load()
    const saved = history.save(entry)

    assert.equal(loaded.ok, false)
    assert.equal(loaded.reason, 'unavailable')
    assert.deepEqual(loaded.entries, [])
    assert.equal(saved.ok, false)
    assert.equal(saved.reason, 'unavailable')
    assert.equal(saved.entries.length, 1)
  })

  it('rechaza entradas inválidas sin escribir en el almacenamiento', () => {
    const storage = createMemoryStorage()
    const history = createHistory(storage)

    const saved = history.save({ id: 'incompleta' })

    assert.equal(saved.ok, false)
    assert.equal(saved.reason, 'invalid')
    assert.deepEqual(saved.entries, [])
    assert.equal(storage.has(HISTORY_KEY), false)
  })
})

describe('isValidHistoryEntry', () => {
  it('acepta una entrada completa del contrato', () => {
    assert.equal(isValidHistoryEntry(makeEntry({ id: 'entry-1' })), true)
  })

  it('rechaza fechas, recetas y preferencias inválidas', () => {
    const entry = makeEntry({ id: 'entry-1' })

    assert.equal(
      isValidHistoryEntry({ ...entry, createdAt: 'no-es-fecha' }),
      false,
    )
    assert.equal(
      isValidHistoryEntry({
        ...entry,
        recipes: [makeRecipe(1), makeRecipe(2), makeRecipe(3)].slice(0, 2),
      }),
      false,
    )
    assert.equal(
      isValidHistoryEntry({
        ...entry,
        preferences: { ...entry.preferences, timeMinutes: 20 },
      }),
      false,
    )
    assert.equal(
      isValidHistoryEntry({
        ...entry,
        ingredients: ['pollo', 'arroz'],
      }),
      false,
    )
    assert.equal(isValidHistoryEntry(null), false)
  })
})
