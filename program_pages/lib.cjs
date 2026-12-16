const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const root = __dirname
const dirs = {
  export: path.join(root, 'export'),
  data: path.join(root, 'data'),
  images: path.join(root, 'images'),
  live: path.join(root, 'live'),
  out: path.join(root, 'out', 'configurator'),
}

function readJson(file, fallback) {
  if (fallback !== undefined && !fs.existsSync(file)) return fallback
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const sorted = Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
  fs.writeFileSync(file, `${JSON.stringify(sorted, null, 1)}\n`)
}

function readJsonDir(dir, names) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'manifest.json')
  return files.filter((f) => !names || names.has(path.basename(f, '.json'))).map((f) => [path.basename(f, '.json'), readJson(path.join(dir, f))])
}

const config = readJson(path.join(root, 'programs.json'))
const programGids = (program) => [program.gid, ...Object.values(program.tiers || {})]
const selected = (keys) => config.programs.filter((p) => !keys.length || keys.includes(p.key))
const gidsOf = (programs) => new Set(programs.flatMap(programGids))
const pageSlug = (program) => program.webflow_slug || program.slug
const hasPage = (program) => Boolean(pageSlug(program)) && !program.tier_of
const shellSlug = (program) => program.shell || program.webflow_slug
const pages = config.programs.filter(hasPage)

function imagesUsedBy(data) {
  return data.moves.flatMap((move) => move.slice(1).filter(Boolean))
}

const hashes = new Map()
function versioned(file) {
  if (!hashes.has(file)) hashes.set(file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 10))
  return `${file}?v=${hashes.get(file)}`
}

async function pool(items, size, work) {
  let next = 0
  const worker = async () => {
    while (next < items.length) await work(items[next++])
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker))
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

module.exports = { root, dirs, readJson, writeJson, readJsonDir, config, programGids, selected, gidsOf, pageSlug, hasPage, shellSlug, pages, imagesUsedBy, versioned, pool, plural }

if (require.main === module) {
  const [command, ...keys] = process.argv.slice(2)
  const programs = selected(keys)
  if (command === 'gids') console.log([...gidsOf(programs)].join(','))
  else if (command === 'shells') console.log([...new Set(programs.map(shellSlug).filter(Boolean))].join(' '))
  else throw new Error('usage: node lib.cjs gids|shells [keys...]')
}
