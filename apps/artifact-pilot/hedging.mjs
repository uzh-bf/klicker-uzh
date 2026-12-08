// Only the discount convention changes between revisions. Asset notionals are
// fixed when the hedge is established, before any scenario is applied.
export function validateHedge(model) {
  if (
    !model ||
    Object.keys(model).some(
      (key) => !['discount', 'kind', 'title', 'font'].includes(key)
    ) ||
    (model.font != null && model.font !== 'comic-sans') ||
    model.kind !== 'liability-hedge-v1' ||
    !['flat', 'spot'].includes(model.discount) ||
    typeof model.title !== 'string' ||
    !model.title.trim() ||
    model.title.length > 100 ||
    /[<>&\p{Cc}]/u.test(model.title)
  )
    throw new Error('Invalid hedging model')
  return {
    kind: model.kind,
    title: model.title,
    discount: model.discount,
    ...(model.font ? { font: model.font } : {}),
  }
}

export function hedgeValues(model, curve) {
  validateHedge(model)
  if (
    !Array.isArray(curve) ||
    curve.length !== 3 ||
    !curve.every((rate) => Number.isFinite(rate) && rate >= -20 && rate <= 100)
  )
    throw new Error('Expected three spot rates between -20 and 100 percent')
  const [short, mid, long] = curve.map((rate) => 1 + rate / 100)
  const baseline = 1000 / 1.05 ** 5
  const assets =
    (baseline / 2) *
    ((1.05 / (model.discount === 'spot' ? short : mid)) ** 2 +
      (1.05 / (model.discount === 'spot' ? long : mid)) ** 8)
  const liability = 1000 / mid ** 5
  return { assets, liability, surplus: assets - liability }
}

export function mountHedge(model) {
  document.body.classList.toggle('hedge-comic', model.font === 'comic-sans')
  const main = document.querySelector('main')
  const heading = document.createElement('h1')
  heading.className = artifactClasses.heading
  heading.textContent = model.title
  const description = document.createElement('p')
  description.textContent =
    model.discount === 'spot'
      ? 'Discount each cash flow at its maturity’s spot rate.'
      : 'Discount every cash flow at the five-year rate.'
  const output = document.createElement('output')
  output.className = artifactClasses.result
  const inputs = []
  const update = () => {
    try {
      const result = hedgeValues(
        model,
        inputs.map((input) => input.valueAsNumber)
      )
      output.textContent = ['assets', 'liability', 'surplus']
        .map((key) => key + ' CHF ' + result[key].toFixed(2))
        .join(' · ')
    } catch {
      output.textContent = 'Enter three valid rates.'
    }
  }
  main.replaceChildren(heading, description)
  for (const years of [2, 5, 8]) {
    const label = document.createElement('label')
    label.className = artifactClasses.label
    label.textContent = years + '-year spot (%) '
    const input = document.createElement('input')
    input.className = artifactClasses.input
    Object.assign(input, {
      type: 'number',
      min: '-20',
      max: '100',
      step: 'any',
      value: '5',
    })
    input.addEventListener('input', update)
    inputs.push(input)
    label.append(input)
    main.append(label)
  }
  const scenarios = document.createElement('table')
  scenarios.className = 'mt-6 w-full'
  const caption = document.createElement('caption')
  caption.className = 'py-2 font-medium'
  caption.textContent = 'Scenario comparison at fixed bond notionals (CHF)'
  scenarios.append(caption)
  const header = scenarios.createTHead().insertRow()
  for (const label of [
    'Curve (2y / 5y / 8y)',
    'Assets',
    'Liability',
    'Surplus',
  ]) {
    const cell = document.createElement('th')
    cell.className = 'py-2'
    cell.scope = 'col'
    cell.textContent = label
    header.append(cell)
  }
  const body = scenarios.createTBody()
  for (const curve of [
    [5, 5, 5],
    [6, 6, 6],
    [4, 5, 6],
    [6, 5, 4],
  ]) {
    const row = body.insertRow()
    const rates = row.insertCell()
    rates.className = 'py-2'
    rates.textContent = curve.join(' / ') + ' %'
    const values = hedgeValues(model, curve)
    for (const key of ['assets', 'liability', 'surplus'])
      row.insertCell().textContent = values[key].toFixed(2)
  }
  main.append(output, scenarios)
  update()
}

export const hedgeLibrary = [validateHedge, hedgeValues, mountHedge]
  .map((fn) => fn.toString())
  .join('\n')
