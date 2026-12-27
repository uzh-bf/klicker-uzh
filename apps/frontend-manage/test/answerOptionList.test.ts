import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAnswerOptionList } from '../src/components/elements/manipulation/options/answerOptionList.ts'

test('takes one answer option per non-empty line', () => {
  assert.deepEqual(parseAnswerOptionList('Alpha\r\n\n  Beta \nGamma\n'), [
    'Alpha',
    'Beta',
    'Gamma',
  ])
})

test('removes markers that enumerate the whole list', () => {
  const expected = ['Alpha', 'Beta']
  assert.deepEqual(parseAnswerOptionList('- Alpha\n- Beta'), expected)
  assert.deepEqual(parseAnswerOptionList('1. Alpha\n2. Beta'), expected)
  assert.deepEqual(parseAnswerOptionList('a) Alpha\nb) Beta'), expected)
  assert.deepEqual(parseAnswerOptionList('(A) Alpha\n(B) Beta'), expected)
})

test('keeps leading characters that belong to the answers', () => {
  for (const options of [
    ['3. Quartal', '4. Quartal'],
    ['-5', '-10'],
    ['1. Alpha', 'Beta'],
  ]) {
    assert.deepEqual(parseAnswerOptionList(options.join('\n')), options)
  }
})

test('escapes a leading quote marker', () => {
  assert.deepEqual(parseAnswerOptionList('> 5\n< 5'), ['\\> 5', '< 5'])
})
