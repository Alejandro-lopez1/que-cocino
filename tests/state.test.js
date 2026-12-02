import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createStore } from '../src/state.js'

describe('createStore', () => {
  it('notifica al suscriptor con el estado inicial', () => {
    const store = createStore({ count: 0 })
    const received = []

    store.subscribe((state) => received.push(state.count))

    assert.deepEqual(received, [0])
  })

  it('actualiza el estado y notifica a los suscriptores', () => {
    const store = createStore({ count: 0 })
    const received = []

    store.subscribe((state) => received.push(state.count))
    store.setState({ count: 1 })

    assert.equal(store.getState().count, 1)
    assert.deepEqual(received, [0, 1])
  })

  it('no notifica cuando el valor no cambia', () => {
    const store = createStore({ count: 0 })
    const received = []

    store.subscribe((state) => received.push(state.count))
    const changed = store.setState({ count: 0 })

    assert.equal(changed, false)
    assert.deepEqual(received, [0])
  })

  it('permite desuscribirse', () => {
    const store = createStore({ count: 0 })
    const received = []

    const unsubscribe = store.subscribe((state) => received.push(state.count))
    unsubscribe()
    store.setState({ count: 1 })

    assert.deepEqual(received, [0])
  })

  it('preserva las claves no incluidas en el patch', () => {
    const store = createStore({ a: 1, b: 2 })
    store.setState({ b: 3 })

    assert.deepEqual(store.getState(), { a: 1, b: 3 })
  })
})
