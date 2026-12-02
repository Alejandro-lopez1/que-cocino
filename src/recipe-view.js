export function getResultsStatus(state) {
  if (!state) return 'idle'
  if (state.isLoading) return 'loading'
  if (state.error) return 'error'
  if (Array.isArray(state.recipes) && state.recipes.length > 0) return 'success'
  return 'idle'
}

export function groupIngredients(ingredients) {
  const available = []
  const missing = []

  for (const item of ingredients) {
    if (item.available) {
      available.push(item)
    } else {
      missing.push(item)
    }
  }

  return { available, missing }
}

export function formatServings(servings) {
  return `${servings} ${servings === 1 ? 'porción' : 'porciones'}`
}

export function getRecipeMeta(recipe) {
  return [
    { label: 'Tiempo', value: `${recipe.time_minutes} min` },
    { label: 'Dificultad', value: recipe.difficulty },
    { label: 'Porciones', value: formatServings(recipe.servings) },
  ]
}

const historyDateFormatter = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

export function formatHistoryDate(isoDate) {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''

  return historyDateFormatter.format(date)
}

export function getHistoryPreferencesText(preferences) {
  const parts = [
    `${preferences.timeMinutes} min`,
    formatServings(preferences.servings),
    preferences.difficulty,
  ]

  if (preferences.restrictions.length > 0) {
    parts.push(preferences.restrictions.join(', '))
  }

  return parts.join(' · ')
}
