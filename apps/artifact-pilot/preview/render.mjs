import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const source = readFileSync(0, 'utf8')
if (Buffer.byteLength(source) > 100000)
  throw Error('Source exceeds the preview limit')
const directory = mkdtempSync(join(tmpdir(), 'artifact-preview-'))
const framePath = join(directory, 'frame.html')
const capturePath = join(directory, 'capture.png')
const previewPath = join(directory, 'preview.webp')
const frame = Buffer.from(source, 'utf8').toString('base64')
writeFileSync(
  framePath,
  '<!doctype html><meta charset="utf-8"><style>*{margin:0;border:0}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" referrerpolicy="no-referrer" src="data:text/html;charset=utf-8;base64,' +
    frame +
    '"></iframe>'
)
execFileSync(
  '/usr/bin/chromium',
  [
    '--headless',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--hide-scrollbars',
    `--user-data-dir=${join(directory, 'profile')}`,
    '--window-size=840,720',
    '--virtual-time-budget=1500',
    `--screenshot=${capturePath}`,
    pathToFileURL(framePath).href,
  ],
  { timeout: 12000, stdio: 'ignore' }
)
execFileSync('/usr/bin/cwebp', [
  '-quiet',
  '-resize',
  '640',
  '0',
  '-q',
  '78',
  capturePath,
  '-o',
  previewPath,
])
process.stdout.write(readFileSync(previewPath))
