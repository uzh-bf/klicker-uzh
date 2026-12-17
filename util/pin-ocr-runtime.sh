#!/usr/bin/env bash
# Run from the donor checkout after committing the complete runtime candidate.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
revision=$(git rev-parse --verify HEAD)
pnpm run format:check
: "${OCR_TEST_DRAFT_BINARY:?Set OCR_TEST_DRAFT_BINARY to the qualified draft executable}"
OCR_REQUIRE_DRAFT_BINARY=1 node --test .github/scripts/ocr-draft-review.test.cjs

checked_revision=$(git rev-parse --verify HEAD)
changes=$(git status --porcelain --untracked-files=all)
if [[ "$checked_revision" != "$revision" || -n "$changes" ]]; then
  echo 'Commit the formatted runtime candidate before updating the caller pin.' >&2
  exit 1
fi

node --input-type=module - "$revision" <<'NODE'
import fs from 'node:fs'
import YAML from 'yaml'
import * as prettier from 'prettier'
import controller from './.github/scripts/ocr-controller.cjs'
controller.verifyRelease()

const file = '.github/workflows/check-ocr-review.yml'
const source = fs.readFileSync(file, 'utf8')
const document = YAML.parseDocument(source)
if (document.errors.length) throw document.errors[0]
const step = document.getIn(['jobs', 'ocr-review', 'steps', 0, 'uses'], true)
const prefix = 'uzh-bf/klicker-uzh/.github/actions/ocr-review@'
const revision = process.argv[2]
const sha = /^[a-f0-9]{40}$/
if (
  !YAML.isScalar(step) || typeof step.value !== 'string' ||
  !step.value.startsWith(prefix) || !sha.test(step.value.slice(prefix.length)) ||
  !sha.test(revision)
) {
  throw new Error('Expected a full donor OCR action commit pin')
}
const [start, end] = step.range
const scalar = source.slice(start, end)
if (!scalar.includes(step.value)) throw new Error('Unsupported caller pin spelling')
const candidate = source.slice(0, start) +
  scalar.replace(step.value, prefix + revision) + source.slice(end)
const options = { ...await prettier.resolveConfig(file), filepath: file }
if (!await prettier.check(candidate, options)) {
  throw new Error('Prospective OCR caller fails formatting')
}
fs.writeFileSync(file, candidate)
NODE
