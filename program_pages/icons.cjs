const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { dirs, readJson, writeJson, readJsonDir, config, gidsOf, pages, pool, plural } = require('./lib.cjs')

const KINDS = [
  { pattern: /^focus-icons\/(\w+)\.svg$/, dir: 'focus-icons' },
  { pattern: /^programs\/(\w+)-icon\.svg$/, dir: 'program-icons' },
]
const PARALLEL = 4
const manifestPath = (dir) => path.join(dirs.images, dir, 'manifest.json')
const md5 = (body) => crypto.createHash('md5').update(body).digest('base64')

function adminPrograms(file) {
  const parsed = readJson(file)
  if (parsed.items) return parsed.items
  const entry = (parsed.log?.entries || []).find((e) => /\/smart_program_admin\/smart_programs(\?|$)/.test(e.request.url) && e.response.content?.text)
  if (!entry) throw new Error(`${file} has no smart_program_admin/smart_programs response`)
  return JSON.parse(entry.response.content.text).items
}

function iconUrls(programs) {
  const urls = {}
  for (const program of programs) {
    if (program.iconUrl) urls[`program-icons/${program.globalId}`] = program.iconUrl
    for (const list of program.focusLists || []) for (const item of list.items || []) if (item.iconUrl) urls[`focus-icons/${item.globalId}`] = item.iconUrl
  }
  return urls
}

function wantedIcons() {
  const shownPrograms = new Set(pages.map((p) => p.gid))
  const wanted = {}
  for (const [, exported] of readJsonDir(dirs.export, gidsOf(config.programs))) {
    const tinted = Object.fromEntries(exported.program.focus_lists.flatMap((l) => l.items).map((i) => [i.id, Boolean(i.tinted)]))
    for (const asset of exported.assets) {
      for (const kind of KINDS) {
        const match = kind.pattern.exec(asset.path)
        if (match && (kind.dir !== 'program-icons' || shownPrograms.has(match[1]))) wanted[`${kind.dir}/${match[1]}`] = { gid: match[1], dir: kind.dir, checksum: asset.checksum, tinted: tinted[match[1]] }
      }
    }
  }
  return wanted
}

function reportNewPrograms(programs) {
  const known = gidsOf(config.programs)
  for (const p of programs.filter((program) => program.iconUrl && !known.has(program.globalId))) {
    const blocked = p.readiness?.blockedCount ? `, fails ${plural(p.readiness.blockedCount, 'readiness check')} in the app` : ''
    console.log(`  in the app but not on the site: ${p.name} (${p.globalId}, ${p.subdomain?.domain?.name || 'no group'}${blocked})`)
  }
}

async function main() {
  const adminFile = process.argv[2]
  const programs = adminFile ? adminPrograms(adminFile) : []
  const urls = iconUrls(programs)
  const manifests = Object.fromEntries(KINDS.map((k) => [k.dir, readJson(manifestPath(k.dir), {})]))
  const missing = []
  let downloaded = 0
  const stale = Object.entries(wantedIcons()).filter(([key, icon]) => manifests[icon.dir][icon.gid]?.checksum !== icon.checksum || !fs.existsSync(path.join(dirs.images, `${key}.svg`)))
  await pool(stale, PARALLEL, async ([key, icon]) => {
    if (!urls[key]) return missing.push(key)
    const response = await fetch(urls[key], { redirect: 'follow' })
    const body = Buffer.from(await response.arrayBuffer())
    if (!response.ok || md5(body) !== icon.checksum) return missing.push(`${key} (download ${response.ok ? "doesn't match core's checksum" : `failed: HTTP ${response.status}`})`)
    fs.mkdirSync(path.join(dirs.images, icon.dir), { recursive: true })
    fs.writeFileSync(path.join(dirs.images, `${key}.svg`), body)
    manifests[icon.dir][icon.gid] = { checksum: icon.checksum, tinted: icon.tinted }
    downloaded++
  })
  for (const [dir, manifest] of Object.entries(manifests)) writeJson(manifestPath(dir), manifest)
  console.log(`icons: ${downloaded} downloaded, ${missing.length} missing`)
  if (missing.length) {
    console.log(`  missing: ${missing.join(', ')}`)
    console.log('  to fetch them, save the admin program list and rerun with --icons <file>: open /content-library/smart-programs in the web app as an admin, DevTools > Network > the "smart_programs" request > Save as HAR (or copy its response to a .json file)')
  }
  reportNewPrograms(programs)
}

main()
