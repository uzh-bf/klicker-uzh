import { validateHedge, hedgeLibrary } from './hedging.mjs'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { artifactClasses, artifactRootClass } from './starter-style.mjs'

export const digest = (value) =>
  createHash('sha256').update(value).digest('hex')
export const stylesheet = readFileSync(
  new URL('./styles.css', import.meta.url),
  'utf8'
)
export const styleHash = createHash('sha256')
  .update(stylesheet)
  .digest('base64')
const styleElement = '<style>' + stylesheet + '</style>'
const bodyClass = artifactRootClass + ' ' + artifactClasses.body
const mainClass = artifactClasses.main
const openingPrefix =
  '<!doctype html><html lang="en" data-klicker-activity-artifact="1"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bond calculator</title>' +
  styleElement +
  '</head><body class="' +
  bodyClass +
  '"><main class="' +
  mainClass +
  '"></main>'
const dataOpening = '<script type="application/json" id="exercise">'
const opening = openingPrefix + dataOpening
const closeData = '</script>'

function validate(exercise) {
  function requireValue(condition) {
    if (!condition) throw new Error('Unsupported bond exercise definition')
  }
  function fields(value, keys) {
    requireValue(value && typeof value === 'object' && !Array.isArray(value))
    const valueKeys = Object.keys(value)
    const allowedKeys = new Set(keys)
    requireValue(
      valueKeys.length === keys.length &&
        valueKeys.every((key) => allowedKeys.has(key))
    )
  }
  fields(exercise, ['title', 'years', 'face', 'cashflows'])
  requireValue(
    typeof exercise.title === 'string' &&
      exercise.title.trim().length > 0 &&
      exercise.title.length <= 100 &&
      !/[<>&\p{Cc}]/u.test(exercise.title)
  )
  requireValue(
    Number.isInteger(exercise.years) &&
      exercise.years >= 1 &&
      exercise.years <= 30
  )
  requireValue(
    Number.isFinite(exercise.face) &&
      exercise.face > 0 &&
      exercise.face <= 1000000
  )
  requireValue(
    Array.isArray(exercise.cashflows) &&
      exercise.cashflows.length > 0 &&
      exercise.cashflows.length <= 8
  )
  for (const flow of exercise.cashflows) {
    fields(flow, ['when', 'amount'])
    requireValue(['maturity', 'year-end'].includes(flow.when))
    requireValue(
      flow.amount === 'face' ||
        (Number.isFinite(flow.amount) &&
          flow.amount >= 0 &&
          flow.amount <= 1000000)
    )
  }
  return exercise
}

function price(exercise, percent) {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100)
    throw new Error('Yield must be between 0 and 100')
  let result = 0
  for (let year = 1; year <= exercise.years; year++) {
    for (const flow of exercise.cashflows) {
      if (flow.when === 'year-end' || year === exercise.years) {
        const amount = flow.amount === 'face' ? exercise.face : flow.amount
        result += amount / (1 + percent / 100) ** year
      }
    }
  }
  return result
}

function mount(exercise) {
  const main = document.querySelector('main')
  const heading = document.createElement('h1')
  heading.className = artifactClasses.heading
  heading.textContent = exercise.title
  const label = document.createElement('label')
  label.className = artifactClasses.label
  label.textContent = 'Yield (%) '
  const input = document.createElement('input')
  input.className = artifactClasses.input
  input.type = 'number'
  input.min = '0'
  input.max = '100'
  input.step = 'any'
  input.value = '5'
  label.append(input)
  const result = document.createElement('output')
  result.className = artifactClasses.result
  function update() {
    result.textContent =
      input.value !== '' && input.validity.valid
        ? 'CHF ' + price(exercise, input.valueAsNumber).toFixed(2)
        : 'Enter a yield between 0 and 100.'
  }
  input.addEventListener('input', update)
  main.replaceChildren(heading, label, result)
  update()
}

const library =
  'const artifactClasses = ' +
  JSON.stringify(artifactClasses) +
  ';\n' +
  [validate, price, mount].map((fn) => fn.toString()).join('\n')
const standalone =
  library +
  '\nmount(validate(JSON.parse(document.getElementById("exercise").textContent)))'
const suffix = closeData + '<script>' + standalone + '</script></body></html>'

const hedgeStyles =
  stylesheet +
  '\n.hedge-comic, .hedge-comic * {font-family:"Comic Sans MS",cursive;}'
const hedgeStyleElement = '<style>' + hedgeStyles + '</style>'
const hedgeOpening = opening
  .replace(styleElement, hedgeStyleElement)
  .replace('artifact="1"', 'artifact="2"')
  .replace('Bond calculator', 'Liability hedging')
const hedgeSuffix =
  closeData +
  '<script>const artifactClasses = ' +
  JSON.stringify(artifactClasses) +
  ';\n' +
  hedgeLibrary +
  '\nmountHedge(validateHedge(JSON.parse(document.getElementById("exercise").textContent)))</script></body></html>'

export function sourceFor(exercise) {
  if (exercise?.kind === 'liability-hedge-v1')
    return hedgeOpening + JSON.stringify(validateHedge(exercise)) + hedgeSuffix
  return opening + JSON.stringify(validate(exercise)) + suffix
}

export function parseSource(html, { strict = true } = {}) {
  const dataStart = typeof html === 'string' ? html.indexOf(dataOpening) : -1
  const dataEnd =
    typeof html === 'string'
      ? html.indexOf(closeData, dataStart + dataOpening.length)
      : -1
  if (
    typeof html === 'string' &&
    Buffer.byteLength(html) <= 65536 &&
    html.startsWith(hedgeOpening) &&
    html.endsWith(hedgeSuffix)
  ) {
    const model = validateHedge(
      JSON.parse(html.slice(hedgeOpening.length, -hedgeSuffix.length))
    )
    if (html !== sourceFor(model)) throw new Error('Noncanonical hedging model')
    return model
  }
  if (
    typeof html !== 'string' ||
    Buffer.byteLength(html) > 65536 ||
    (strict
      ? !html.startsWith(opening) || !html.endsWith(suffix)
      : dataStart === -1 || dataEnd === -1)
  ) {
    throw new Error(
      'Use the pilot bond calculator template and edit its exercise definition'
    )
  }
  const json = html.slice(
    strict ? opening.length : dataStart + dataOpening.length,
    strict ? html.length - suffix.length : dataEnd
  )
  if (json.includes('<'))
    throw new Error('Unexpected markup in exercise definition')
  const model = JSON.parse(json)
  if (!strict && model?.kind === 'liability-hedge-v1')
    return validateHedge(model)
  return validate(model)
}

export const baseExercise = {
  title: 'Zero-coupon bond',
  years: 2,
  face: 1000,
  cashflows: [{ when: 'maturity', amount: 'face' }],
}

function frameProgram(allowedParents) {
  if (parent === window) return

  const parents = new Set(allowedParents)
  const pendingPorts = new Set()
  let lastExercise = null
  let scenarioListener
  let resizeObserver

  for (const parentOrigin of parents) {
    const channel = new MessageChannel()
    pendingPorts.add(channel.port1)
    channel.port1.addEventListener('message', (event) => {
      if (event.data?.type !== 'activity-artifact') return

      for (const pending of pendingPorts) {
        if (pending !== channel.port1) pending.close()
      }
      pendingPorts.clear()
      pendingPorts.add(channel.port1)

      try {
        const hedging = event.data.exercise?.kind === 'liability-hedge-v1'
        const exercise = hedging
          ? validateHedge(event.data.exercise)
          : validate(event.data.exercise)
        const serialized = JSON.stringify(exercise)
        if (event.data.fitContent && !resizeObserver) {
          const body = document.body
          body.classList.remove('min-h-screen')
          resizeObserver = new ResizeObserver(() => {
            const height = Math.ceil(body.getBoundingClientRect().bottom)
            parent.postMessage(
              { type: 'activity-artifact-height', height },
              parentOrigin
            )
          })
          resizeObserver.observe(body)
        }
        if (serialized === lastExercise) return
        lastExercise = serialized
        if (scenarioListener)
          document.removeEventListener('input', scenarioListener)
        if (hedging) mountHedge(exercise)
        else mount(exercise)
        if (hedging && event.data.reportScenario) {
          scenarioListener = () =>
            channel.port1.postMessage({
              type: 'hedge-rates',
              rates: Array.from(
                document.querySelectorAll('main input[type=number]'),
                (input) => input.valueAsNumber
              ),
            })
          document.addEventListener('input', scenarioListener)
          scenarioListener()
        }
      } catch {
        lastExercise = null
        document.querySelector('main').replaceChildren()
      }
    })
    channel.port1.start()
    parent.postMessage({ type: 'activity-artifact-ready' }, parentOrigin, [
      channel.port2,
    ])
  }
}

// The frame contains no private data until its authorized parent sends an exercise.
export function frame(parents) {
  const script =
    library +
    '\n' +
    hedgeLibrary +
    '\nconst parents = ' +
    JSON.stringify(parents) +
    ';\n(' +
    frameProgram.toString() +
    ')(parents);'
  const hash = createHash('sha256').update(script).digest('base64')
  return {
    html:
      '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Activity calculator</title>' +
      hedgeStyleElement +
      '</head><body class="' +
      bodyClass +
      '"><main class="' +
      mainClass +
      '"></main><script>' +
      script +
      '</script></body></html>',
    policy:
      "default-src 'none'; style-src 'sha256-" +
      createHash('sha256').update(hedgeStyles).digest('base64') +
      "'; script-src 'sha256-" +
      hash +
      "'; form-action 'none'; base-uri 'none'; frame-ancestors " +
      parents.join(' ') +
      '; sandbox allow-scripts',
  }
}

export { price }
