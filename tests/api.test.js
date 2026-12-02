import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ApiError,
  generateRecipes,
  isValidRecipesResponse,
  REQUEST_TIMEOUT_MS,
} from '../src/api.js'

const ENV = {
  VITE_SUPABASE_URL: 'https://example.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'publishable-key',
}

const PAYLOAD = {
  ingredients: ['pollo', 'arroz', 'tomate'],
  preferences: {
    timeMinutes: 30,
    servings: 2,
    difficulty: 'Fácil',
    restrictions: [],
  },
}

function makeRecipe(overrides = {}) {
  return {
    title: 'Pollo al horno',
    description: 'Receta simple.',
    time_minutes: 30,
    difficulty: 'Fácil',
    servings: 2,
    ingredients: [
      { name: 'pollo', quantity: '2 pechugas', available: true },
      { name: 'limón', quantity: '1', available: false },
    ],
    steps: ['Condimentar el pollo.', 'Hornear 25 minutos.'],
    tips: 'Servir caliente.',
    ...overrides,
  }
}

const SUCCESS = {
  success: true,
  model: 'openai/gpt-oss-20b',
  recipes: [
    makeRecipe(),
    makeRecipe({ title: 'Arroz primavera' }),
    makeRecipe({ title: 'Ensalada fresca' }),
  ],
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function okFetch(data = SUCCESS) {
  return async () => jsonResponse(data)
}

describe('generateRecipes', () => {
  it('hace POST al endpoint con apikey y bearer de la publishable key', async () => {
    let captured = null
    const fetchImpl = async (url, init) => {
      captured = { url, init }
      return jsonResponse(SUCCESS)
    }

    const data = await generateRecipes(PAYLOAD, { fetchImpl, env: ENV })

    assert.equal(
      captured.url,
      'https://example.supabase.co/functions/v1/generate-recipes',
    )
    assert.equal(captured.init.method, 'POST')
    assert.equal(captured.init.headers['Content-Type'], 'application/json')
    assert.equal(
      captured.init.headers.apikey,
      ENV.VITE_SUPABASE_ANON_KEY,
    )
    assert.equal(
      captured.init.headers.Authorization,
      `Bearer ${ENV.VITE_SUPABASE_ANON_KEY}`,
    )
    assert.deepEqual(JSON.parse(captured.init.body), PAYLOAD)
    assert.ok(captured.init.signal instanceof AbortSignal)
    assert.equal(data.recipes.length, 3)
  })

  it('normaliza la barra final de la URL base', async () => {
    let capturedUrl = ''
    const fetchImpl = async (url) => {
      capturedUrl = url
      return jsonResponse(SUCCESS)
    }

    await generateRecipes(PAYLOAD, {
      fetchImpl,
      env: { ...ENV, VITE_SUPABASE_URL: 'https://example.supabase.co///' },
    })

    assert.equal(
      capturedUrl,
      'https://example.supabase.co/functions/v1/generate-recipes',
    )
  })

  it('devuelve la respuesta validada con las tres recetas', async () => {
    const data = await generateRecipes(PAYLOAD, {
      fetchImpl: okFetch(),
      env: ENV,
    })

    assert.deepEqual(data, SUCCESS)
  })

  it('expone un timeout por defecto de 60 segundos', () => {
    assert.equal(REQUEST_TIMEOUT_MS, 60_000)
  })

  const httpCases = [
    { status: 400, code: 'bad_request' },
    { status: 429, code: 'rate_limit' },
    { status: 500, code: 'server' },
    { status: 502, code: 'bad_gateway' },
  ]

  for (const { status, code } of httpCases) {
    it(`diferencia HTTP ${status} como ${code}`, async () => {
      const fetchImpl = async () =>
        jsonResponse({ error: `Error del servidor ${status}` }, status)

      await assert.rejects(
        generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
        (error) => {
          assert.ok(error instanceof ApiError)
          assert.equal(error.code, code)
          assert.equal(error.status, status)
          assert.equal(error.message, `Error del servidor ${status}`)
          return true
        },
      )
    })
  }

  it('usa un mensaje propio si el 429 no trae detalle', async () => {
    const fetchImpl = async () => new Response('too many requests', { status: 429 })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'rate_limit')
        assert.match(error.message, /límite de solicitudes/)
        return true
      },
    )
  })

  it('usa un mensaje propio si el 400 no trae detalle', async () => {
    const fetchImpl = async () => new Response('bad request', { status: 400 })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'bad_request')
        assert.match(error.message, /datos ingresados/)
        return true
      },
    )
  })

  it('usa un mensaje propio si el 500 no trae detalle', async () => {
    const fetchImpl = async () => new Response('server error', { status: 500 })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'server')
        assert.match(error.message, /error interno/)
        return true
      },
    )
  })

  it('usa un mensaje propio si el 502 no trae detalle', async () => {
    const fetchImpl = async () => new Response('bad gateway', { status: 502 })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'bad_gateway')
        assert.match(error.message, /No pudimos generar las recetas/)
        return true
      },
    )
  })

  it('distingue errores de red', async () => {
    const fetchImpl = async () => {
      throw new TypeError('fetch failed')
    }

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.ok(error instanceof ApiError)
        assert.equal(error.code, 'network')
        assert.match(error.message, /No pudimos conectarnos/)
        return true
      },
    )
  })

  it('aborta y reporta timeout', async () => {
    const fetchImpl = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        )
      })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV, timeoutMs: 10 }),
      (error) => {
        assert.equal(error.code, 'timeout')
        assert.match(error.message, /tardó demasiado/)
        return true
      },
    )
  })

  it('distingue la cancelación externa del timeout', async () => {
    const controller = new AbortController()
    const fetchImpl = (_url, init) =>
      new Promise((_resolve, reject) => {
        const abort = () =>
          reject(new DOMException('Aborted', 'AbortError'))
        if (init.signal.aborted) {
          abort()
          return
        }
        init.signal.addEventListener('abort', abort)
      })

    const promise = generateRecipes(PAYLOAD, {
      fetchImpl,
      env: ENV,
      signal: controller.signal,
      timeoutMs: 1_000,
    })
    controller.abort()

    await assert.rejects(promise, (error) => {
      assert.equal(error.code, 'aborted')
      return true
    })
  })

  it('rechaza respuestas con menos de tres recetas', async () => {
    const fetchImpl = okFetch({ ...SUCCESS, recipes: SUCCESS.recipes.slice(0, 2) })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'invalid_response')
        return true
      },
    )
  })

  it('rechaza recetas con campos inválidos', async () => {
    const fetchImpl = okFetch({
      ...SUCCESS,
      recipes: [makeRecipe({ steps: [] }), makeRecipe(), makeRecipe()],
    })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'invalid_response')
        return true
      },
    )
  })

  it('rechaza respuestas que no son JSON', async () => {
    const fetchImpl = async () => new Response('ok', { status: 200 })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'invalid_response')
        return true
      },
    )
  })

  it('rechaza respuestas con success falso', async () => {
    const fetchImpl = okFetch({ ...SUCCESS, success: false })

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: ENV }),
      (error) => {
        assert.equal(error.code, 'invalid_response')
        return true
      },
    )
  })

  it('exige la configuración de entorno sin llamar a fetch', async () => {
    let called = false
    const fetchImpl = async () => {
      called = true
      return jsonResponse(SUCCESS)
    }

    await assert.rejects(
      generateRecipes(PAYLOAD, { fetchImpl, env: {} }),
      (error) => {
        assert.ok(error instanceof ApiError)
        assert.equal(error.code, 'config')
        assert.match(error.message, /VITE_SUPABASE_URL/)
        return true
      },
    )

    assert.equal(called, false)
  })
})

describe('isValidRecipesResponse', () => {
  it('acepta la respuesta completa del contrato', () => {
    assert.equal(isValidRecipesResponse(SUCCESS), true)
  })

  it('rechaza estructuras incompletas', () => {
    assert.equal(isValidRecipesResponse(null), false)
    assert.equal(isValidRecipesResponse({}), false)
    assert.equal(
      isValidRecipesResponse({ ...SUCCESS, recipes: [] }),
      false,
    )
    assert.equal(
      isValidRecipesResponse({
        ...SUCCESS,
        recipes: [makeRecipe({ difficulty: 'facil' }), makeRecipe(), makeRecipe()],
      }),
      false,
    )
    assert.equal(
      isValidRecipesResponse({
        ...SUCCESS,
        recipes: [
          makeRecipe({
            ingredients: [{ name: 'pollo', quantity: '1', available: 'sí' }],
          }),
          makeRecipe(),
          makeRecipe(),
        ],
      }),
      false,
    )
  })
})
