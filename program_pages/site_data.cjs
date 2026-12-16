const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { root, dirs, readJson, writeJson, selected, gidsOf, plural } = require('./lib.cjs')

const keys = process.argv.slice(2)
const mapValues = (object, fn) => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, fn(value)]))
const setsLabel = (sets) => plural(sets.reduce((sum, s) => sum + s.count, 0), 'set')

function focusItem(item) {
  const icon = item.icon && fs.existsSync(path.join(dirs.images, item.icon)) ? item.icon : null
  return { title: item.title, description: item.description, color: item.color, icon }
}

function siteData(exported) {
  const moves = []
  const moveIndex = new Map()
  const moveOf = (key) => {
    if (!moveIndex.has(key)) {
      const { name, image, image_female: imageFemale } = exported.movements[key]
      moveIndex.set(key, moves.length)
      moves.push(imageFemale ? [name, image, imageFemale] : image ? [name, image] : [name])
    }
    return moveIndex.get(key)
  }
  const day = (built) => ({
    minutes: built.minutes,
    blocks: built.blocks.map((b) => ({
      name: b.name,
      sub: b.type,
      minutes: b.minutes,
      groupings: b.groups.map((g) => ({ movements: g.map((m) => ({ n: moveOf(m.movement), label: setsLabel(m.sets) })) })),
    })),
    skipped: built.skipped.map((s) => ({ name: s.name, sub: s.type, minutes: s.minutes })),
  })
  const program = exported.program
  const builtDays = (byBucket) => mapValues(byBucket, (days) => mapValues(days, day))
  const planWeek = (w) => [w.label || w.block_type, w.intensity_level || 1, w.block_type, w.seed_week]
  const dimensionDescriptions = {}
  for (const d of program.dimensions) {
    dimensionDescriptions[d.name] = { description: d.description, options: Object.fromEntries(d.options.map((o) => [o.name, o.description])) }
  }
  const used = (name) => exported.variants.some((v) => v.options[name])
  return {
    source: {},
    program: { plan_weeks: program.plan_weeks, plan_length_weeks: program.plan_length_weeks, buckets: program.duration_buckets },
    dims: program.dimensions
      .filter((d) => used(d.name))
      .map((d) => ({ name: d.name, options: d.options.filter((o) => exported.variants.some((v) => v.options[d.name] === o.name)).map((o) => o.name) })),
    variants: exported.variants.map((v) => ({
      name: v.name,
      dims: v.options,
      dpw: v.default_days_per_week,
      bucket: v.default_duration_bucket,
      seed: v.seed_week,
      plans: mapValues(v.plans || { [program.plan_weeks]: v.plan || [] }, (weeks) => weeks.map(planWeek)),
      weeks: v.weeks,
      days: builtDays(v.days),
      otherStarts: mapValues(v.other_starts || {}, (start) => ({ weeks: start.weeks, days: builtDays(start.days) })),
    })),
    moves,
    meta: {
      description: program.description,
      emphasis_max: program.emphases.length ? program.emphases[0].max : 7,
      emphases: program.emphases.map((e) => ({ name: e.name, grade: e.grade })),
      focus_lists: program.focus_lists.map((l) => ({ title: l.title, description: l.description, items: l.items.map(focusItem) })),
      dimension_descriptions: dimensionDescriptions,
    },
  }
}

const versionsFile = path.join(root, 'versions.json')
const versions = readJson(versionsFile, {})

function updatedOn(gid, data, fetchedAt) {
  const shown = crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16)
  const known = versions[gid]
  if (known && known.shown === shown) return known.updated
  const updated = fetchedAt.slice(0, 10)
  versions[gid] = { shown, updated }
  return updated
}

fs.mkdirSync(dirs.data, { recursive: true })
for (const gid of gidsOf(selected(keys))) {
  const exported = readJson(path.join(dirs.export, `${gid}.json`))
  if (exported.format !== 1) throw new Error(`${gid}: unknown export format ${exported.format}`)
  const data = siteData(exported)
  data.source.updated = updatedOn(gid, data, exported.fetched_at)
  const text = JSON.stringify(data)
  fs.writeFileSync(path.join(dirs.data, `${gid}.json`), text)
  console.log(`${exported.program.name}: ${text.length.toLocaleString()} bytes, ${data.variants.length} variants, export ${exported.version.slice(0, 12)} from core ${exported.core_sha.slice(0, 9)}`)
}
writeJson(versionsFile, versions)
