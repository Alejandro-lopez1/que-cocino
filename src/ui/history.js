import { el } from '../dom.js'
import {
  formatHistoryDate,
  getHistoryPreferencesText,
} from '../recipe-view.js'

export function createHistoryPanel({
  store,
  list,
  empty,
  notice,
  resultsTitle,
}) {
  function selectEntry(entry) {
    store.setState({
      recipes: entry.recipes,
      error: '',
      isLoading: false,
      activeHistoryId: entry.id,
    })
    resultsTitle.focus()
  }

  function renderItem(entry, activeHistoryId, disabled) {
    const isActive = entry.id === activeHistoryId

    const button = el(
      'button',
      {
        class: 'history-item',
        type: 'button',
        'aria-current': isActive ? 'true' : null,
        disabled,
      },
      [
        el('span', { class: 'history-item__top' }, [
          el('span', { class: 'history-item__date' }, [
            el('span', { class: 'visually-hidden' }, ['Ver recetas: ']),
            formatHistoryDate(entry.createdAt),
          ]),
          isActive
            ? el('span', { class: 'history-item__badge' }, ['Seleccionada'])
            : null,
        ]),
        el('span', { class: 'history-item__ingredients' }, [
          entry.ingredients.join(' · '),
        ]),
        el('span', { class: 'history-item__meta' }, [
          getHistoryPreferencesText(entry.preferences),
        ]),
      ],
    )

    button.addEventListener('click', () => selectEntry(entry))

    return el('li', { class: 'history__item' }, [button])
  }

  function render(state) {
    const entries = Array.isArray(state.history) ? state.history : []

    empty.hidden = entries.length > 0
    list.replaceChildren(
      ...entries.map((entry) =>
        renderItem(entry, state.activeHistoryId, state.isLoading),
      ),
    )

    if (state.historyError) {
      notice.textContent = state.historyError
      notice.hidden = false
    } else {
      notice.textContent = ''
      notice.hidden = true
    }
  }

  store.subscribe(render)
}
