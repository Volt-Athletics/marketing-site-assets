const fs = require('fs')
const path = require('path')
const { closingDiv } = require('./shell.cjs')
const { dirs, readJson, programGids, pages, plural } = require('./lib.cjs')

const problems = []
const problem = (where, what) => problems.push(`${where}: ${what}`)

function checkImages(where, html) {
  for (const [, image] of html.matchAll(/src="\.\.\/images\/([^"?]+)"/g)) if (!fs.existsSync(path.join(dirs.images, image))) problem(where, `missing image ${image}`)
}

function checkPage(program) {
  const where = program.key
  const pageFile = path.join(dirs.out, `${program.key}.html`)
  if (!fs.existsSync(pageFile)) return problem(where, 'page was not built')
  const html = fs.readFileSync(pageFile, 'utf8')
  const h1s = (html.match(/<h1\b/g) || []).length
  if (h1s !== 1) problem(where, `${h1s} H1 headings, expected 1`)
  if (!/<title>[^<]+<\/title>/.test(html)) problem(where, 'empty page title')
  const week = html.indexOf('<div class="slider-list pp-week" id="week">')
  if (week < 0 || !html.slice(week, closingDiv(html, week)).includes('class="slider-card')) problem(where, 'no sample week')
  const visible = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
  if (/>[^<]*\b(undefined|NaN|null)\b[^<]*</.test(visible)) problem(where, 'shows "undefined", "NaN" or "null" text')
  checkImages(where, html)
  if (!fs.existsSync(path.join(dirs.images, 'program-icons', `${program.gid}.svg`))) problem(where, 'missing program icon')
  for (const gid of programGids(program)) {
    if (!fs.existsSync(path.join(dirs.data, `${gid}.json`))) {
      problem(where, `missing data/${gid}.json`)
      continue
    }
    const exportFile = path.join(dirs.export, `${gid}.json`)
    if (!fs.existsSync(exportFile)) continue
    for (const item of readJson(exportFile).program.focus_lists.flatMap((l) => l.items)) {
      if (item.icon && !fs.existsSync(path.join(dirs.images, item.icon))) problem(where, `missing icon for "${item.title}" (run refresh with --icons)`)
    }
  }
}

function checkIndex() {
  const indexFile = path.join(dirs.out, 'index.html')
  if (!fs.existsSync(indexFile)) return problem('index', 'page was not built')
  const html = fs.readFileSync(indexFile, 'utf8')
  for (const program of pages) if (!html.includes(`href="${program.key}.html"`)) problem('index', `no card for ${program.label}`)
  checkImages('index', html)
}

pages.forEach(checkPage)
checkIndex()
if (problems.length) {
  console.log(`check: ${plural(problems.length, 'problem')}`)
  for (const line of problems) console.log(`  ${line}`)
  process.exitCode = 1
} else {
  console.log(`check: ${pages.length} pages and the index look right`)
}
