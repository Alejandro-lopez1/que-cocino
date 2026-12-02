export function requireElement(selector, scope = document) {
  const element = scope.querySelector(selector)
  if (!element) {
    throw new Error(`No se encontró el elemento requerido: ${selector}`)
  }
  return element
}

/**
 * Crea un nodo sin usar innerHTML. Los hijos pueden ser nodos o texto.
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag)
  const { class: className, text, dataset, ...attributes } = props

  if (className) node.className = className
  if (text !== undefined) node.textContent = text

  if (dataset) {
    for (const [key, value] of Object.entries(dataset)) {
      node.dataset[key] = String(value)
    }
  }

  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue
    node.setAttribute(name, value === true ? '' : String(value))
  }

  for (const child of children) {
    if (child === null || child === undefined || child === false) continue
    node.append(
      child instanceof Node ? child : document.createTextNode(String(child)),
    )
  }

  return node
}
