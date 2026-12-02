/**
 * Store mínimo con suscripción. El estado es de solo lectura para los
 * consumidores: solo se modifica a través de `setState`.
 */
export function createStore(initialState) {
  let state = initialState
  const listeners = new Set()

  function notify() {
    for (const listener of listeners) listener(state)
  }

  return {
    getState() {
      return state
    },

    setState(patch) {
      const changed = Object.entries(patch).some(
        ([key, value]) => !Object.is(state[key], value),
      )
      if (!changed) return false

      state = { ...state, ...patch }
      notify()
      return true
    },

    subscribe(listener) {
      listeners.add(listener)
      listener(state)
      return () => listeners.delete(listener)
    },
  }
}
