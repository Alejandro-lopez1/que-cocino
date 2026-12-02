import { LIMITS } from '../constants.js'
import { clampServings } from '../validation.js'

export function createPreferences({
  store,
  form,
  servingsInput,
  servingsDecrease,
  servingsIncrease,
  customInput,
}) {
  const timeInputs = [...form.querySelectorAll('input[name="timeMinutes"]')]
  const difficultyInputs = [
    ...form.querySelectorAll('input[name="difficulty"]'),
  ]
  const restrictionInputs = [
    ...form.querySelectorAll('input[name="restrictions"]'),
  ]

  function setServings(value) {
    const servings = clampServings(value)
    if (servings === null) return false

    store.setState({ servings })
    servingsInput.value = String(servings)
    return true
  }

  function commitServings() {
    if (!setServings(servingsInput.value)) {
      setServings(store.getState().servings)
    }
  }

  form.addEventListener('change', (event) => {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) return

    if (target.name === 'timeMinutes') {
      store.setState({ timeMinutes: Number(target.value) })
      return
    }

    if (target.name === 'difficulty') {
      store.setState({ difficulty: target.value })
      return
    }

    if (target.name === 'restrictions') {
      const restrictions = restrictionInputs
        .filter((checkbox) => checkbox.checked)
        .map((checkbox) => checkbox.value)

      store.setState({ restrictions })
    }
  })

  customInput.addEventListener('input', () => {
    store.setState({ customRestriction: customInput.value })
  })

  servingsDecrease.addEventListener('click', () => {
    setServings(store.getState().servings - 1)
  })

  servingsIncrease.addEventListener('click', () => {
    setServings(store.getState().servings + 1)
  })

  servingsInput.addEventListener('input', () => {
    if (servingsInput.value === '') return

    const value = Number(servingsInput.value)
    if (
      Number.isInteger(value) &&
      value >= LIMITS.minServings &&
      value <= LIMITS.maxServings
    ) {
      store.setState({ servings: value })
    }
  })

  servingsInput.addEventListener('change', commitServings)
  servingsInput.addEventListener('blur', commitServings)

  store.subscribe((state) => {
    for (const radio of timeInputs) {
      radio.checked = Number(radio.value) === state.timeMinutes
    }

    for (const radio of difficultyInputs) {
      radio.checked = radio.value === state.difficulty
    }

    for (const checkbox of restrictionInputs) {
      checkbox.checked = state.restrictions.includes(checkbox.value)
    }

    const servings = String(state.servings)
    if (servingsInput.value !== servings) {
      servingsInput.value = servings
    }

    servingsDecrease.disabled = state.servings <= LIMITS.minServings
    servingsIncrease.disabled = state.servings >= LIMITS.maxServings

    if (customInput.value !== state.customRestriction) {
      customInput.value = state.customRestriction
    }
  })
}
