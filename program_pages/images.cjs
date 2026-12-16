const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { dirs, readJson, writeJson, readJsonDir, config, gidsOf, imagesUsedBy, pool } = require('./lib.cjs')

const manifestFile = path.join(dirs.images, 'movements', 'manifest.json')
const IMAGE_SIGNATURES = [Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from([0xff, 0xd8, 0xff])]
const PARALLEL = 4
const fingerprint = (url) => crypto.createHash('sha256').update(url).digest('hex').slice(0, 16)

function wanted() {
  const gids = gidsOf(config.programs)
  const used = new Set(readJsonDir(dirs.data, gids).flatMap(([, data]) => imagesUsedBy(data)))
  const byPath = {}
  for (const [, exported] of readJsonDir(dirs.export, gids)) {
    for (const asset of exported.assets) if (asset.path.startsWith('movements/') && asset.url && used.has(asset.path)) byPath[asset.path] = asset.url
  }
  return byPath
}

async function download(relative, url) {
  const response = await fetch(url, { redirect: 'follow' })
  if (!response.ok) throw new Error(`${relative}: HTTP ${response.status}`)
  const body = Buffer.from(await response.arrayBuffer())
  if (!IMAGE_SIGNATURES.some((s) => body.subarray(0, s.length).equals(s))) throw new Error(`${relative}: not an image`)
  const target = path.join(dirs.images, relative)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, body)
}

async function main() {
  const manifest = readJson(manifestFile, {})
  const all = wanted()
  const todo = Object.entries(all).filter(([relative, url]) => manifest[relative] !== fingerprint(url) || !fs.existsSync(path.join(dirs.images, relative)))
  const failures = []
  await pool(todo, PARALLEL, async ([relative, url]) => {
    try {
      await download(relative, url)
      manifest[relative] = fingerprint(url)
    } catch (error) {
      failures.push(error.message)
    }
  })
  writeJson(manifestFile, manifest)
  console.log(`images: ${Object.keys(all).length} wanted, ${todo.length - failures.length} downloaded, ${failures.length} failed`)
  for (const message of failures) console.log(`  ${message}`)
  if (failures.length) process.exitCode = 1
}

main()
