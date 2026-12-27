import type {
  ElementBlockFormValues,
  ElementInstanceFormInput,
} from '../components/activities/creation/WizardLayout'

/**
 * Add a newly created element to the blocks of a live quiz. Without a target
 * block, the first empty block is filled before a new block is appended, so
 * that questions are asked one after the other by default.
 */
export function addElementToBlocks(
  blocks: ElementBlockFormValues[],
  element: ElementInstanceFormInput,
  targetBlockIx?: number
): ElementBlockFormValues[] {
  const blockIx =
    typeof targetBlockIx !== 'undefined' && targetBlockIx < blocks.length
      ? targetBlockIx
      : blocks.findIndex((block) => block.elements.length === 0)

  if (blockIx === -1) {
    return [...blocks, { timeLimit: undefined, elements: [element] }]
  }

  return blocks.map((block, ix) =>
    ix === blockIx
      ? { ...block, elements: [...block.elements, element] }
      : block
  )
}
