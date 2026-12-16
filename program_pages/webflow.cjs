const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const { configuratorPage, borrowedShell, defaultState, SCRIPTS } = require('./configurator.cjs')
const { library, previewWeek } = require('./index.cjs')
const { closingDiv } = require('./shell.cjs')
const { root, dirs, readJson, pages } = require('./lib.cjs')

const REPO = 'Volt-Athletics/marketing-site-assets'
const COLLECTION = '6b22d96228aedbb2571bace0'
const API = 'https://api.webflow.com/v2'
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }
const unescape = (text) => text.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => ENTITIES[entity])

function pushedCommit() {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
  const head = git('rev-parse', 'HEAD')
  if (!git('branch', '-r', '--contains', head)) throw new Error(`commit ${head.slice(0, 9)} is not on GitHub yet; push it first so jsDelivr can serve it`)
  const served = ['images', 'data', 'configurator.css', ...SCRIPTS]
  if (git('status', '--porcelain', '--', ...served)) throw new Error(`uncommitted changes in ${served.join(', ')}; commit and push them first`)
  return head
}

function between(html, startMarker, endMarker) {
  const start = html.indexOf(startMarker)
  const end = html.indexOf(endMarker, start)
  if (start < 0 || end < 0) throw new Error(`page has no ${startMarker}`)
  return html.slice(start, end)
}

function fieldsFor(program, base) {
  const assets = { images: `${base}/images/`, data: (gid) => `${base}/data/${gid}.json` }
  const data = readJson(path.join(dirs.data, `${program.gid}.json`))
  const html = configuratorPage(borrowedShell(program), program, data, defaultState(program, data), assets)
  const contentStart = html.indexOf('<div class="modal-content">')
  const content = html.slice(contentStart + '<div class="modal-content">'.length, closingDiv(html, contentStart) - '</div>'.length)
  return {
    name: program.label,
    slug: program.webflow_slug || program.slug,
    'seo-title': unescape(between(html, '<title>', '</title>').slice('<title>'.length)),
    'meta-description': unescape(/<meta content="([^"]*)" name="description"\/>/.exec(html)[1]),
    'content-html': `<link rel="stylesheet" href="${base}/configurator.css">${content}`,
    'closing-html': `${between(html, '<section class="teams-section"', '<footer class="footer')}${SCRIPTS.map((file) => `<script src="${base}/${file}"></script>`).join('')}`,
  }
}

function token() {
  return execFileSync('security', ['find-generic-password', '-s', 'volt-webflow-site-token', '-w'], { encoding: 'utf8' }).trim()
}

async function webflow(method, route, body) {
  const response = await fetch(`${API}${route}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const json = await response.json()
  if (!response.ok) throw new Error(`Webflow ${method} ${route}: HTTP ${response.status} ${JSON.stringify(json).slice(0, 300)}`)
  return json
}

async function push(allFields) {
  const { items } = await webflow('GET', `/collections/${COLLECTION}/items?limit=100`)
  const idBySlug = Object.fromEntries(items.map((item) => [item.fieldData.slug, item.id]))
  const updates = allFields.filter((f) => idBySlug[f.slug]).map((fieldData) => ({ id: idBySlug[fieldData.slug], fieldData }))
  const creates = allFields.filter((f) => !idBySlug[f.slug]).map((fieldData) => ({ isDraft: true, fieldData }))
  if (updates.length) await webflow('PATCH', `/collections/${COLLECTION}/items`, { items: updates })
  if (creates.length) await webflow('POST', `/collections/${COLLECTION}/items`, { items: creates })
  console.log(`webflow: ${updates.length} updated, ${creates.length} created as drafts; nothing published`)
}

async function main() {
  const args = process.argv.slice(2)
  const keys = args.filter((a) => a !== '--push')
  const commit = pushedCommit()
  const base = `https://cdn.jsdelivr.net/gh/${REPO}@${commit}/program_pages`
  const out = path.join(root, 'out', 'webflow')
  fs.mkdirSync(out, { recursive: true })
  const allFields = pages.filter((p) => !keys.length || keys.includes(p.key)).map((program) => {
    const fields = fieldsFor(program, base)
    fs.writeFileSync(path.join(out, `${program.key}.json`), `${JSON.stringify(fields, null, 1)}\n`)
    console.log(`${program.key}: content ${fields['content-html'].length.toLocaleString()} chars, closing ${fields['closing-html'].length.toLocaleString()} chars`)
    return fields
  })
  const indexLibrary = `<div class="program-library-programs">${library({ programs: '/programs-new', images: `${base}/images/` })}</div>`
  const indexWeek = `<link rel="stylesheet" href="${base}/configurator.css">${previewWeek(`${base}/images/`)}`
  fs.writeFileSync(path.join(out, 'index-library.html'), indexLibrary)
  fs.writeFileSync(path.join(out, 'index-week.html'), indexWeek)
  console.log(`index: library ${indexLibrary.length.toLocaleString()} chars, week ${indexWeek.length.toLocaleString()} chars`)
  console.log(`webflow: assets from ${base}`)
  if (args.includes('--push')) await push(allFields)
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
