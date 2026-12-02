// Fake DOM mínimo para tests sin dependencias. No emula CSS ni eventos
// reales del navegador; solo permite verificar la construcción de nodos.
export class FakeNode {
  constructor() {
    this.childNodes = []
  }

  append(...children) {
    for (const child of children) {
      if (child instanceof FakeFragment) {
        this.append(...[...child.childNodes])
      } else {
        this.childNodes.push(child)
      }
    }
  }

  replaceChildren(...children) {
    this.childNodes = []
    this.append(...children)
  }

  get textContent() {
    return this.childNodes.map((child) => child.textContent).join('')
  }

  set textContent(value) {
    this.childNodes = []
    if (String(value).length > 0) {
      this.append(new FakeText(String(value)))
    }
  }
}

export class FakeText extends FakeNode {
  constructor(data) {
    super()
    this.data = String(data)
  }

  get textContent() {
    return this.data
  }

  set textContent(value) {
    this.data = String(value)
  }

  cloneNode() {
    return new FakeText(this.data)
  }
}

export class FakeElement extends FakeNode {
  constructor(tagName) {
    super()
    this.tagName = tagName.toUpperCase()
    this.className = ''
    this.attributes = {}
    this.dataset = {}
    this.listeners = {}
    this.hidden = false
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value)
  }

  getAttribute(name) {
    return this.attributes[name] ?? null
  }

  removeAttribute(name) {
    delete this.attributes[name]
  }

  addEventListener(type, handler) {
    this.listeners[type] ??= []
    this.listeners[type].push(handler)
  }

  dispatch(type) {
    for (const handler of this.listeners[type] ?? []) {
      handler({ type })
    }
  }

  focus() {
    focusedElement = this
  }

  cloneNode(deep = false) {
    const clone = new FakeElement(this.tagName)
    clone.className = this.className
    clone.attributes = { ...this.attributes }
    clone.dataset = { ...this.dataset }
    clone.hidden = this.hidden
    if (deep) {
      clone.append(...this.childNodes.map((child) => child.cloneNode(true)))
    }
    return clone
  }
}

export class FakeFragment extends FakeNode {
  cloneNode(deep = false) {
    const clone = new FakeFragment()
    if (deep) {
      clone.append(...this.childNodes.map((child) => child.cloneNode(true)))
    }
    return clone
  }
}

let focusedElement = null

export function installFakeDom() {
  globalThis.Node = FakeNode
  globalThis.document = {
    createElement: (tagName) => new FakeElement(tagName),
    createTextNode: (data) => new FakeText(data),
  }
}

export function getFocusedElement() {
  return focusedElement
}

export function resetFocus() {
  focusedElement = null
}

export function walk(node, visit) {
  visit(node)
  for (const child of node.childNodes ?? []) {
    walk(child, visit)
  }
}

export function findAll(root, predicate) {
  const found = []
  walk(root, (node) => {
    if (predicate(node)) found.push(node)
  })
  return found
}

export function hasClass(node, name) {
  return (
    typeof node.className === 'string' &&
    node.className.split(/\s+/).includes(name)
  )
}

export function makeTemplate(node) {
  const content = new FakeFragment()
  content.append(node)
  return { content }
}
