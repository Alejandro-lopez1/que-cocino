import { el } from '../dom.js'
import { getRecipeMeta, groupIngredients } from '../recipe-view.js'

function buildIngredientGroup({ modifier, title, icon, items, emptyText }) {
  return el('div', {
    class: `ingredient-group ingredient-group--${modifier}`,
  }, [
    el('h5', { class: 'ingredient-group__title' }, [
      el('span', {
        class: 'ingredient-group__icon',
        'aria-hidden': 'true',
      }, [icon]),
      el('span', {}, [title]),
      items.length > 0
        ? el('span', { class: 'ingredient-group__count' }, [String(items.length)])
        : null,
    ]),
    items.length === 0
      ? el('p', { class: 'ingredient-group__empty muted' }, [emptyText])
      : el('ul', { class: 'ingredient-list' }, items.map((item) =>
          el('li', { class: 'ingredient' }, [
            el('span', { class: 'ingredient__name' }, [item.name]),
            item.quantity.trim().length > 0
              ? el('span', { class: 'ingredient__quantity' }, [item.quantity])
              : null,
          ]),
        )),
  ])
}

export function createRecipeCard(recipe, index) {
  const baseId = `recipe-${index}`
  const titleId = `${baseId}-title`
  const ingredientsId = `${baseId}-ingredients`
  const stepsId = `${baseId}-steps`
  const tipsId = `${baseId}-tips`

  const { available, missing } = groupIngredients(recipe.ingredients)
  const description = recipe.description.trim()
  const tips = recipe.tips.trim()

  const sections = [
    el('section', {
      class: 'recipe-card__section',
      'aria-labelledby': ingredientsId,
    }, [
      el('h4', { id: ingredientsId, class: 'recipe-card__subtitle' }, [
        'Ingredientes',
      ]),
      el('div', { class: 'ingredient-groups' }, [
        buildIngredientGroup({
          modifier: 'available',
          title: 'Tenés',
          icon: '✓',
          items: available,
          emptyText: 'No indicaste ingredientes disponibles.',
        }),
        buildIngredientGroup({
          modifier: 'missing',
          title: 'Te falta',
          icon: '!',
          items: missing,
          emptyText: 'No te falta ningún ingrediente.',
        }),
      ]),
    ]),
    el('section', {
      class: 'recipe-card__section',
      'aria-labelledby': stepsId,
    }, [
      el('h4', { id: stepsId, class: 'recipe-card__subtitle' }, [
        'Paso a paso',
      ]),
      el('ol', { class: 'recipe-steps' }, recipe.steps.map((step) =>
        el('li', {}, [step]),
      )),
    ]),
  ]

  if (tips.length > 0) {
    sections.push(
      el('section', {
        class: 'recipe-card__section recipe-card__section--tip',
        'aria-labelledby': tipsId,
      }, [
        el('h4', { id: tipsId, class: 'recipe-card__subtitle' }, ['Consejo']),
        el('p', { class: 'recipe-card__tip' }, [tips]),
      ]),
    )
  }

  return el('article', {
    class: 'recipe-card',
    'aria-labelledby': titleId,
  }, [
    el('header', { class: 'recipe-card__header' }, [
      el('h3', { id: titleId, class: 'recipe-card__title' }, [recipe.title]),
      description.length > 0
        ? el('p', { class: 'recipe-card__description' }, [description])
        : null,
      el('ul', {
        class: 'recipe-card__meta',
        'aria-label': 'Detalles de la receta',
      }, getRecipeMeta(recipe).map(({ label, value }) =>
        el('li', { class: 'recipe-card__meta-item' }, [
          el('span', { class: 'visually-hidden' }, [`${label}: `]),
          value,
        ]),
      )),
    ]),
    ...sections,
  ])
}
