export const LIMITS = {
  minIngredients: 3,
  maxIngredients: 10,
  maxIngredientLength: 60,
  minServings: 1,
  maxServings: 8,
  maxRestrictions: 10,
}

export const TIME_OPTIONS = [15, 30, 45, 60]

export const DIFFICULTIES = ['Fácil', 'Media', 'Difícil']

export const INITIAL_STATE = {
  ingredients: [],
  timeMinutes: 30,
  servings: 2,
  difficulty: 'Fácil',
  restrictions: [],
  customRestriction: '',
  isLoading: false,
  recipes: null,
  error: '',
  history: [],
  activeHistoryId: null,
  historyError: '',
}
