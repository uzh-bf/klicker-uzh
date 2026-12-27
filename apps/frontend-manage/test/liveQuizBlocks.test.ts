import assert from 'node:assert/strict'
import { addElementToBlocks } from '../src/lib/liveQuizBlocks.ts'
import { suggestElementTitle } from '../src/lib/suggestElementTitle.ts'

const element = (id: number) => ({ id }) as never
const ids = (blocks: ReturnType<typeof addElementToBlocks>) =>
  blocks.map((block) => block.elements.map(({ id }) => id))

const empty = [{ timeLimit: 30, elements: [] }]

// the first empty block is filled and keeps its settings
const first = addElementToBlocks(empty, element(1))
assert.deepEqual(ids(first), [[1]])
assert.equal(first[0].timeLimit, 30)
assert.deepEqual(ids(empty), [[]])

// further elements are asked in separate blocks, unless a block is targeted
const second = addElementToBlocks(first, element(2))
assert.deepEqual(ids(second), [[1], [2]])
assert.deepEqual(ids(addElementToBlocks(second, element(3), 0)), [[1, 3], [2]])

// a target block that was removed in the meantime does not lose the element
assert.deepEqual(ids(addElementToBlocks(second, element(3), 5)), [
  [1],
  [2],
  [3],
])
assert.deepEqual(ids(addElementToBlocks([], element(1))), [[1]])

assert.equal(suggestElementTitle('  What is\n 2 + 2? '), 'What is 2 + 2?')
assert.equal(suggestElementTitle(''), '')
const long = suggestElementTitle('word '.repeat(40))
assert.ok(long.length <= 60)
assert.ok(long.endsWith('word…'))
assert.equal(suggestElementTitle('x'.repeat(100)).length, 60)
