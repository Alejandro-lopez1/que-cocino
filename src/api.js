import { DIFFICULTIES } from './constants.js'

export const REQUEST_TIMEOUT_MS = 60_000
export const FUNCTION_PATH = '/functions/v1/generate-recipes'

export class ApiError extends Error {
  constructor(message, { code = 'unknown', status = 0, cause } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    if (cause !== undefined) this.cause = cause
  }
}

function resolveConfig(env) {
  const url =
    typeof env?.VITE_SUPABASE_URL === 'string'
      ? env.VITE_SUPABASE_URL.trim().replace(/\/+$/, '')
      : ''
  const key =
    typeof env?.VITE_SUPABASE_ANON_KEY === 'string'
      ? env.VITE_SUPABASE_ANON_KEY.trim()
      : ''

  if (!url || !key) {
    throw new ApiError(
      'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.',
      { code: 'config' },
    )
  }

  return { url, key }
}

function getServerMessage(data) {
  return typeof data?.error === 'string' && data.error.trim().length > 0
    ? data.error.trim()
    : ''
}

function mapHttpError(status, data) {
  const message = getServerMessage(data)

  switch (status) {
    case 400:
      return new ApiError(
        message || 'Revisá los datos ingresados e intentá de nuevo.',
        { code: 'bad_request', status },
      )
    case 429:
      return new ApiError(
        message ||
          'Se alcanzó el límite de solicitudes. Intentá de nuevo en unos minutos.',
        { code: 'rate_limit', status },
      )
    case 500:
      return new ApiError(
        message || 'El servicio tuvo un error interno. Intentá de nuevo.',
        { code: 'server', status },
      )
    case 502:
      return new ApiError(
        message || 'No pudimos generar las recetas. Intentá de nuevo.',
        { code: 'bad_gateway', status },
      )
    default:
      return new ApiError(
        message || `Ocurrió un error inesperado (HTTP ${status}).`,
        { code: 'http', status },
      )
  }
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFilledText(value) {
  return typeof value === 'string' && value.trim().length > 0
}

export function isValidRecipe(value) {
  return (
    isObject(value) &&
    isFilledText(value.title) &&
    typeof value.description === 'string' &&
    Number.isInteger(value.time_minutes) &&
    value.time_minutes > 0 &&
    DIFFICULTIES.includes(value.difficulty) &&
    Number.isInteger(value.servings) &&
    value.servings > 0 &&
    Array.isArray(value.ingredients) &&
    value.ingredients.length > 0 &&
    value.ingredients.every(
      (item) =>
        isObject(item) &&
        isFilledText(item.name) &&
        typeof item.quantity === 'string' &&
        typeof item.available === 'boolean',
    ) &&
    Array.isArray(value.steps) &&
    value.steps.length > 0 &&
    value.steps.every(isFilledText) &&
    typeof value.tips === 'string'
  )
}

export function isValidRecipesResponse(data) {
  return (
    isObject(data) &&
    data.success === true &&
    Array.isArray(data.recipes) &&
    data.recipes.length === 3 &&
    data.recipes.every(isValidRecipe)
  )
}

async function parseResponse(response) {
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    throw mapHttpError(response.status, data)
  }

  if (!isValidRecipesResponse(data)) {
    throw new ApiError(
      'La respuesta del servicio no tiene el formato esperado. Intentá de nuevo.',
      { code: 'invalid_response', status: response.status },
    )
  }

  return data
}

export async function generateRecipes(payload, options = {}) {
  const {
    fetchImpl = globalThis.fetch,
    env = import.meta.env ?? {},
    timeoutMs = REQUEST_TIMEOUT_MS,
    signal: externalSignal,
  } = options

  const config = resolveConfig(env)

  if (typeof fetchImpl !== 'function') {
    throw new ApiError('No hay un cliente HTTP disponible.', { code: 'config' })
  }

  const controller = new AbortController()
  const abortFromOutside = () => controller.abort()

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort()
    } else {
      externalSignal.addEventListener('abort', abortFromOutside, { once: true })
    }
  }

  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(`${config.url}${FUNCTION_PATH}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    return await parseResponse(response)
  } catch (error) {
    if (error instanceof ApiError) throw error

    const aborted = error?.name === 'AbortError'

    if (aborted) {
      if (externalSignal?.aborted) {
        throw new ApiError('La solicitud se canceló.', {
          code: 'aborted',
          cause: error,
        })
      }

      throw new ApiError('La generación tardó demasiado. Intentá de nuevo.', {
        code: 'timeout',
        cause: error,
      })
    }

    throw new ApiError(
      'No pudimos conectarnos con el servicio. Revisá tu conexión e intentá de nuevo.',
      { code: 'network', cause: error },
    )
  } finally {
    clearTimeout(timeoutId)
    if (externalSignal) {
      externalSignal.removeEventListener('abort', abortFromOutside)
    }
  }
}
