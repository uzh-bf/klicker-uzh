import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const source = readFileSync(0, 'utf8')
if (Buffer.byteLength(source) > 100000)
  throw Error('Source exceeds the preview limit')
const frame = Buffer.from(source, 'utf8').toString('base64')
writeFileSync(
  '/tmp/frame.html',
  '<!doctype html><meta charset="utf-8"><style>*{margin:0;border:0}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" referrerpolicy="no-referrer" src="data:text/html;charset=utf-8;base64,' +
    frame +
    '"></iframe>'
)
execFileSync(
  'chromium',
  [
    '--headless',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--hide-scrollbars',
    '--user-data-dir=/tmp/profile',
    '--window-size=840,720',
    '--virtual-time-budget=1500',
    '--screenshot=/tmp/capture.png',
    'file:///tmp/frame.html',
  ],
  { timeout: 12000, stdio: 'ignore' }
)
execFileSync('cwebp', [
  '-quiet',
  '-resize',
  '640',
  '0',
  '-q',
  '78',
  '/tmp/capture.png',
  '-o',
  '/tmp/preview.webp',
])
process.stdout.write(readFileSync('/tmp/preview.webp'))
