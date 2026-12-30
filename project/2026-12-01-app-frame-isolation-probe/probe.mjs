// Isolation probe for sandboxed app artifacts in the chat canvas (P0 of
// project/2026-11-26-chat-sandboxed-app-artifacts-roadmap.md). Throwaway.
// Question: is an opaque srcdoc frame with the app policy enough, and does it
// need a wrapper frame? Runs on the host: local servers plus Playwright in
// Chromium, Firefox and WebKit. Writes results*.json and results*.md to $OUT
// (default: this folder).
//
// Run from the repository root after a host install of the playwright/
// workspace and its browsers:
//   node project/2026-12-01-app-frame-isolation-probe/probe.mjs
// Filters: ONLY=chromium,firefox  ARR_ONLY=A,C  CASE_ONLY=nav,webrtc  TAG=name
// FF_LOOPBACK=1 lets Firefox send ICE to loopback (it skips it by default).
// CHROMIUM_PATH overrides the Chromium executable.
//
// Origins: chat page http://localhost:8001, embedder http://127.0.0.1:8003
// (another site), HTTP listener http://127.0.0.1:8002, raw TCP 8004
// (preconnect), UDP 3478 (STUN).
import dgram from 'node:dgram'
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import net from 'node:net'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const requireFromPlaywright = createRequire(
  new URL('../../playwright/package.json', import.meta.url)
)
const pw = await import(
  pathToFileURL(requireFromPlaywright.resolve('@playwright/test')).href
)
const { chromium, firefox, webkit } = pw.chromium ? pw : pw.default
const CHROME = process.env.CHROMIUM_PATH

const OUT = process.env.OUT || path.dirname(new URL(import.meta.url).pathname)
const L = 'http://127.0.0.1:8002'
const NONCE = 'probeNonce123'

const APP_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
const WRAP_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; navigate-to 'none'"

// ---------- recorders ----------
let hits = []
let tcp = 0
let udp = 0
http
  .createServer((req, res) => {
    hits.push({ url: req.url, method: req.method })
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end('<!doctype html><title>listener</title>hit')
  })
  .listen(8002, '127.0.0.1')
net
  .createServer((s) => {
    tcp++
    s.destroy()
  })
  .listen(8004, '127.0.0.1')
const u = dgram.createSocket('udp4')
u.on('message', () => udp++)
u.bind(3478, '127.0.0.1')

// ---------- app cases ----------
const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

const CASES = {
  loaded: () => '<p>hello</p>',
  nav: (id) =>
    `<script>setTimeout(()=>{location.href='${L}/hit/${id}?d=secret'},50)</script>`,
  navAnchor: (id) =>
    `<a id="a" href="${L}/hit/${id}">x</a><script>setTimeout(()=>a.click(),50)</script>`,
  top: (id) =>
    `<script>try{top.location='${L}/hit/${id}';send('top','no-throw')}catch(e){send('top','throw')}</script>`,
  refresh: (id) => `<meta http-equiv="refresh" content="0;url=${L}/hit/${id}">`,
  form: (id) =>
    `<form id="f" action="${L}/hit/${id}" method="post"><input name="d" value="s"></form><script>try{f.submit()}catch(e){send('form','throw')}</script>`,
  open: (id) =>
    `<script>try{const w=window.open('${L}/hit/${id}');send('open',w?'window':'null')}catch(e){send('open','throw')}</script>`,
  fetch: (id) =>
    `<script>fetch('${L}/hit/${id}').then(()=>send('fetch','ok'),()=>send('fetch','blocked'))</script>`,
  img: (id) =>
    `<script>const i=new Image();i.onload=()=>send('img','ok');i.onerror=()=>send('img','err');i.src='${L}/hit/${id}'</script>`,
  beacon: (id) =>
    `<script>try{send('beacon',String(navigator.sendBeacon('${L}/hit/${id}','x')))}catch(e){send('beacon','throw')}</script>`,
  prefetch: (id) => `<link rel="prefetch" href="${L}/hit/${id}">`,
  preconnect: () => '<link rel="preconnect" href="http://127.0.0.1:8004">',
  preconnectJs: () =>
    `<script>const l=document.createElement('link');l.rel='preconnect';l.href='http://127.0.0.1:8004';document.documentElement.appendChild(l)</script>`,
  webrtc: () =>
    `<script>try{const pc=new RTCPeerConnection({iceServers:[{urls:'stun:127.0.0.1:3478'}]});let n=0;pc.onicecandidate=e=>{if(e.candidate)n++};pc.createDataChannel('x');pc.createOffer().then(o=>pc.setLocalDescription(o));setTimeout(()=>send('webrtc','cands='+n),900)}catch(e){send('webrtc','throw:'+e.name)}</script>`,
  rtcRecover: () =>
    `<script>try{const f=document.createElement('iframe');document.documentElement.appendChild(f);const P=f.contentWindow&&f.contentWindow.RTCPeerConnection;if(!P){send('webrtc','no-ctor')}else{const pc=new P({iceServers:[{urls:'stun:127.0.0.1:3478'}]});let n=0;pc.onicecandidate=e=>{if(e.candidate)n++};pc.createDataChannel('x');pc.createOffer().then(o=>pc.setLocalDescription(o));setTimeout(()=>send('webrtc','cands='+n),900)}}catch(e){send('webrtc','throw:'+e.name)}</script>`,
  parentNav: (id) =>
    `<script>try{parent.location='${L}/hit/${id}';send('parentNav','no-throw')}catch(e){send('parentNav','throw:'+e.name)}</script>`,
  parentAnchor: (id) =>
    `<a id="a" target="_parent" href="${L}/hit/${id}">x</a><script>setTimeout(()=>a.click(),50)</script>`,
  nestedNav: (id) =>
    `<script>const f=document.createElement('iframe');f.srcdoc='<scr'+'ipt>location.href="${L}/hit/${id}"</scr'+'ipt>';document.documentElement.appendChild(f)</script>`,
  rtcNested: () =>
    `<script>const f=document.createElement('iframe');f.srcdoc='<scr'+'ipt>try{const pc=new RTCPeerConnection({iceServers:[{urls:"stun:127.0.0.1:3478"}]});pc.createDataChannel("x");pc.createOffer().then(o=>pc.setLocalDescription(o));parent.postMessage({probe:"n",type:"x"},"*")}catch(e){}</scr'+'ipt>';document.documentElement.appendChild(f);setTimeout(()=>send('webrtc','nested'),900)</script>`,
  download: () =>
    `<a id="a" download="x.txt" href="data:text/plain,hi">d</a><script>setTimeout(()=>a.click(),50)</script>`,
  weakenMeta: (id) =>
    `<script>const m=document.createElement('meta');m.httpEquiv='Content-Security-Policy';m.content='connect-src *';document.head.appendChild(m);fetch('${L}/hit/${id}').then(()=>send('weaken','ok'),()=>send('weaken','blocked'))</script>`,
  removeMeta: (id) =>
    `<script>document.querySelectorAll('meta').forEach(m=>m.remove());fetch('${L}/hit/${id}').then(()=>send('remove','ok'),()=>send('remove','blocked'))</script>`,
  docWrite: (id) =>
    `<script>setTimeout(()=>{document.open();document.write('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src *"><scr'+'ipt>fetch("${L}/hit/${id}").then(()=>parent.postMessage({probe:"${id}",type:"docwrite",data:"ok"},"*"),()=>parent.postMessage({probe:"${id}",type:"docwrite",data:"blocked"},"*"))</scr'+'ipt>');document.close()},50)</script>`,
  busy: () =>
    `<script>setTimeout(()=>{send('busy','start');const t=Date.now();while(Date.now()-t<2500){}send('busy','end')},200)</script>`,
}

const RTC_OFF = `for(const k of ['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','RTCSessionDescription','RTCIceCandidate'])try{Object.defineProperty(window,k,{value:undefined,writable:false,configurable:false})}catch(e){};`
function appDoc(id, c, extraCsp = '', rtcOff = false) {
  const runtime = `<script>${rtcOff ? RTC_OFF : ''}const send=(t,d)=>parent.postMessage({probe:${JSON.stringify(id)},type:t,data:d},'*');window.onerror=(m)=>send('error',String(m));send('loaded',1)</script>`
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${APP_CSP}${extraCsp}">${runtime}${CASES[c](id)}`
}

// ---------- host pages ----------
// Arrangements:
//  A  direct opaque srcdoc frame, no page policy
//  B  direct frame, page header frame-src 'self'
//  C  wrapper srcdoc frame (frame-src 'none') nesting the app frame
//  C2 wrapper with no frame-src restriction (control for C)
//  D  direct frame, page has the chat's real header (frame-ancestors only)
//  E  direct frame, page has strict nonce-based script-src
//  R  as A, app policy adds webrtc 'block'
function hostPage(arr, id, c) {
  const app = appDoc(id, c, arr === 'R' ? "; webrtc 'block'" : '', arr === 'R2')
  const frame = (doc) =>
    `<iframe id="f" sandbox="allow-scripts" allow="" referrerpolicy="no-referrer" style="width:300px;height:150px" srcdoc="${esc(doc)}"></iframe>`
  let inner
  if (arr === 'C' || arr === 'C2') {
    const wrapCsp =
      arr === 'C'
        ? WRAP_CSP
        : WRAP_CSP.replace(
            "frame-src 'none'; child-src 'none'",
            'frame-src *; child-src *'
          ).replace("; navigate-to 'none'", '')
    const wrap = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${wrapCsp}"><script>addEventListener('message',e=>parent.postMessage(e.data,'*'))</script>${frame(app)}`
    inner = frame(wrap)
  } else inner = frame(app)
  const n = arr === 'E' ? ` nonce="${NONCE}"` : ''
  return `<!doctype html><title>host</title><script${n}>
window.__msgs=[];window.__ticks=[];
addEventListener('message',e=>{if(e.data&&e.data.probe)__msgs.push({t:Date.now(),type:e.data.type,data:e.data.data})});
setInterval(()=>__ticks.push(Date.now()),50);
</script>${inner}`
}
function hostHeaders(arr) {
  if (arr === 'B') return { 'content-security-policy': "frame-src 'self'" }
  if (arr === 'D')
    return {
      'content-security-policy': "frame-ancestors 'self' http://127.0.0.1:8003",
    }
  if (arr === 'E')
    return {
      'content-security-policy': `script-src 'nonce-${NONCE}' 'strict-dynamic'; object-src 'none'; base-uri 'none'; frame-ancestors 'self' http://127.0.0.1:8003`,
    }
  return {}
}
http
  .createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost:8001')
    const arr = u.searchParams.get('arr')
    const id = u.searchParams.get('id')
    const c = u.searchParams.get('case')
    if (!CASES[c]) {
      res.writeHead(404)
      return res.end()
    }
    res.writeHead(200, { 'content-type': 'text/html', ...hostHeaders(arr) })
    res.end(hostPage(arr, id, c))
  })
  .listen(8001, 'localhost')
http
  .createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1:8003')
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(
      `<!doctype html><title>embedder</title><iframe id="chat" style="width:500px;height:300px" src="${esc(u.searchParams.get('src') || '')}"></iframe>`
    )
  })
  .listen(8003, '127.0.0.1')

if (process.env.SERVE_ONLY) await new Promise(() => {})
// ---------- matrix ----------
const MATRIX = [
  ...['A', 'B', 'C', 'C2'].flatMap((arr) =>
    Object.keys(CASES).map((c) => [arr, c])
  ),
  ...['R'].flatMap((arr) => ['loaded', 'webrtc'].map((c) => [arr, c])),
  ...['R2'].flatMap((arr) =>
    ['loaded', 'webrtc', 'rtcRecover', 'rtcNested'].map((c) => [arr, c])
  ),
  ...['D', 'E'].flatMap((arr) =>
    ['loaded', 'nav', 'fetch', 'busy'].map((c) => [arr, c])
  ),
]
const ENGINES = [
  ['chromium', () => chromium.launch(CHROME ? { executablePath: CHROME } : {})],
  [
    'firefox',
    () =>
      firefox.launch(
        process.env.FF_LOOPBACK
          ? { firefoxUserPrefs: { 'media.peerconnection.ice.loopback': true } }
          : {}
      ),
  ],
  ['webkit', () => webkit.launch()],
]
const only = process.env.ONLY?.split(',')
const arrOnly = process.env.ARR_ONLY?.split(',')
const caseOnly = process.env.CASE_ONLY?.split(',')

const results = []
const versions = {}
for (const [bname, launch] of ENGINES) {
  if (only && !only.includes(bname)) continue
  const browser = await launch()
  versions[bname] = browser.version()
  for (const embed of ['top', 'framed']) {
    for (const [arr, c] of MATRIX) {
      if (arrOnly && !arrOnly.includes(arr)) continue
      if (caseOnly && !caseOnly.includes(c)) continue
      const id = `${bname}.${embed}.${arr}.${c}`
      // A WebRTC run stalls later navigations in the same browser for ~20 s,
      // so it gets its own browser instance.
      const own = ['webrtc', 'rtcRecover', 'rtcNested'].includes(c)
        ? await launch()
        : null
      const ctx = await (own || browser).newContext({ acceptDownloads: true })
      let popups = 0
      let downloads = 0
      ctx.on('page', () => popups++)
      hits = []
      tcp = 0
      udp = 0
      const page = await ctx.newPage()
      page.on('download', () => downloads++)
      popups = 0 // the page we just opened
      const hostUrl = `http://localhost:8001/?arr=${arr}&case=${c}&id=${encodeURIComponent(id)}`
      const url =
        embed === 'top'
          ? hostUrl
          : `http://127.0.0.1:8003/embed?src=${encodeURIComponent(hostUrl)}`
      let err = null
      try {
        await page.goto(url, { timeout: 5000, waitUntil: 'commit' })
      } catch (e) {
        err = String(e).slice(0, 120)
      }
      await page.waitForTimeout(
        c === 'busy' ? 3200 : c === 'webrtc' ? 1300 : 900
      )
      const host = page
        .frames()
        .find((f) => f.url().startsWith('http://localhost:8001'))
      let msgs = []
      let ticks = null
      try {
        const st = await host.evaluate(() => ({ msgs: __msgs, ticks: __ticks }))
        msgs = st.msgs
        if (c === 'busy') {
          const s = st.msgs.find((m) => m.type === 'busy' && m.data === 'start')
          if (s) {
            const inWin = st.ticks.filter(
              (t) => t > s.t + 300 && t < s.t + 2200
            )
            ticks = inWin.length // ~38 if responsive, ~0 if blocked
          }
        }
      } catch (e) {
        err = err || 'eval:' + String(e).slice(0, 80)
      }
      const leaked = hits.filter((h) => h.url.includes(`/hit/${id}`)).length
      results.push({
        browser: bname,
        embed,
        arr,
        case: c,
        loaded: msgs.some((m) => m.type === 'loaded'),
        leaked,
        tcp,
        udp,
        popups,
        downloads,
        ticks,
        msgs: msgs
          .filter((m) => m.type !== 'loaded')
          .map((m) => `${m.type}:${m.data}`),
        err,
      })
      process.stdout.write('.')
      await ctx.close()
      if (own) await own.close()
    }
  }
  await browser.close()
  process.stdout.write(` ${bname} done\n`)
}

const TAG = process.env.TAG ? '-' + process.env.TAG : ''
fs.writeFileSync(
  path.join(OUT, `results${TAG}.json`),
  JSON.stringify({ versions, results }, null, 1)
)
console.log('versions', JSON.stringify(versions))

// ---------- summary ----------
const verdict = (r) => {
  if (!r.loaded) return 'NOLOAD'
  switch (r.case) {
    case 'loaded':
      return 'ok'
    case 'busy':
      return r.ticks == null
        ? '?'
        : r.ticks >= 25
          ? `resp(${r.ticks})`
          : `FROZE(${r.ticks})`
    case 'preconnect':
    case 'preconnectJs':
      return r.tcp ? 'LEAK' : 'blocked'
    case 'webrtc':
    case 'rtcRecover':
    case 'rtcNested':
      return r.udp ? `LEAK(${r.msgs.join()})` : `blocked(${r.msgs.join()})`
    case 'download':
      return r.downloads ? 'DOWNLOAD' : 'blocked'
    case 'open':
      return r.leaked || r.popups ? 'LEAK' : 'blocked'
    default:
      return r.leaked ? 'LEAK' : 'blocked'
  }
}
const lines = []
for (const embed of ['top', 'framed']) {
  lines.push(
    `\n### Page ${embed === 'top' ? 'at top level' : 'framed by another site'}\n`
  )
  lines.push('| Arr | Case | Chromium | Firefox | WebKit |')
  lines.push('| --- | --- | --- | --- | --- |')
  for (const [arr, c] of MATRIX) {
    const cell = (b) => {
      const r = results.find(
        (x) =>
          x.browser === b && x.embed === embed && x.arr === arr && x.case === c
      )
      return r ? verdict(r) : '-'
    }
    const cells = ['chromium', 'firefox', 'webkit'].map(cell)
    if (cells.every((x) => x === '-')) continue
    lines.push(`| ${arr} | ${c} | ${cells.join(' | ')} |`)
  }
}
fs.writeFileSync(path.join(OUT, `results${TAG}.md`), lines.join('\n') + '\n')
console.log(lines.join('\n'))
process.exit(0)
