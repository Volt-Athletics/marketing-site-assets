const fs = require('fs')
const path = require('path')
const { root, dirs, readJson, writeJson, readJsonDir, config, gidsOf, pages, imagesUsedBy, plural } = require('./lib.cjs')

const dryRun = process.argv.includes('--dry-run')
const gids = gidsOf(config.programs)
const removed = []

function remove(file) {
  if (!dryRun) fs.rmSync(file)
  removed.push(path.relative(root, file))
}

const used = new Set(pages.map((p) => `program-icons/${p.gid}.svg`))
for (const [gid, data] of readJsonDir(dirs.data)) {
  if (!gids.has(gid)) {
    remove(path.join(dirs.data, `${gid}.json`))
    continue
  }
  for (const image of imagesUsedBy(data)) used.add(image)
  for (const list of data.meta?.focus_lists || []) for (const item of list.items) if (item.icon) used.add(item.icon)
}

function pruneDir(dir, keyOf) {
  const full = path.join(dirs.images, dir)
  if (!fs.existsSync(full)) return
  const manifestFile = path.join(full, 'manifest.json')
  const manifest = readJson(manifestFile, {})
  for (const file of fs.readdirSync(full).filter((f) => f !== 'manifest.json')) {
    if (used.has(`${dir}/${file}`)) continue
    remove(path.join(full, file))
    delete manifest[keyOf(file)]
  }
  if (!dryRun) writeJson(manifestFile, manifest)
}

pruneDir('movements', (file) => `movements/${file}`)
pruneDir('focus-icons', (file) => path.basename(file, '.svg'))
pruneDir('program-icons', (file) => path.basename(file, '.svg'))

console.log(`prune: ${dryRun ? 'would remove' : 'removed'} ${plural(removed.length, 'unused file')}`)
for (const file of removed) console.log(`  ${file}`)
