const fs = require('fs')
const path = require('path')
const L = require('./site_lookup.js')
const P = require('./page_render.js')
const SEO = require('./seo.cjs')
const { replaceDiv, replaceOnce } = require('./shell.cjs')
const { dirs, pageSlug, pages, readJson } = require('./lib.cjs')
const { defaultState } = require('./configurator.cjs')

const GROUPS = [
  { name: 'Athletic Performance', noun: 'sports' },
  { name: 'Strength & Fitness', noun: 'fitness goals' },
  { name: 'Tactical Readiness', noun: 'tactical jobs' },
]

const LOCAL = { programs: '/training-programs', images: '../images/' }

function card(program, links) {
  return `<div role="listitem" class="program-grid-item w-col w-col-4"><a href="${links.programs}/${pageSlug(program)}" class="program-library-button w-inline-block"><img src="${links.images}program-icons/${program.gid}.svg" loading="lazy" width="48" height="48" alt="" class="program-library-button-icon"/><div class="heading-6">${P.esc(program.label)}</div></a></div>`
}

function library(links = LOCAL) {
  return GROUPS.map((group) => {
    const members = pages.filter((p) => p.group === group.name).sort((a, b) => a.label.localeCompare(b.label))
    return `<div class="program-library-program-content"><h2 class="heading-5 center">${P.esc(group.name)}</h2><div role="list" class="program-grid w-row">${members.map((p) => card(p, links)).join('')}</div></div>`
  }).join('<div class="divider"></div>')
}

function previewWeek(images = LOCAL.images) {
  const program = pages.find((p) => p.key === 'all-around-athlete')
  const data = readJson(path.join(dirs.data, `${program.gid}.json`))
  const variant = L.findVariant(data, defaultState(program, data).dims)
  const week = L.weekFor(variant, variant.dpw, variant.bucket, data.program.plan_weeks)
  return `<div class="slider-list pp-week">${P.weekHtml(week, data.moves, { imageBase: images })}</div>`
}

function counts(pages) {
  return GROUPS.map((g) => `${pages.filter((p) => p.group === g.name).length} ${g.noun}`)
}

function indexPage(shell) {
  const [sports, goals, tactical] = counts(pages)
  const title = 'Training Programs for Sports, Fitness and Tactical Jobs | Volt Athletics'
  const description = `Volt training programs for ${sports}, ${goals} and ${tactical}, designed by strength coaches and fitted to your schedule. Preview a sample week of any program.`
  let html = shell
    .replace(/<script>\s*document\.addEventListener\('DOMContentLoaded', \(\) => \{\s*const modal = [\s\S]*?<\/script>/, '')
    .replace(/<script>\s*document\.addEventListener\("DOMContentLoaded"[\s\S]*?<\/script>/, '')
    .replace(/<div\s+data-program-preview-url="[^"]*"\s+style="display: ?none;"\s*><\/div>/, '')
    .replace(/<div class="modal-wrapper">[\s\S]*?<iframe class="modal-iframe"[^>]*><\/iframe>\s*<\/div>\s*<\/div>/, '')
  html = replaceOnce(SEO.withMeta(html, title, description), /<div class="heading">Programs built with purpose\.<\/div>/, '<h1 class="heading">Training programs built with purpose</h1>', 'index heading')
  html = replaceDiv(html, '<div class="program-library-programs">', `<div class="program-library-programs">${library()}</div>`)
  html = replaceDiv(html, '<div class="slider-list">', previewWeek())
  return SEO.asPreview(SEO.headingsToH2(html))
}

module.exports = { library, previewWeek }

if (require.main === module) {
  const missing = pages.filter((p) => !GROUPS.some((g) => g.name === p.group))
  if (missing.length) throw new Error(`no group for ${missing.map((p) => p.key).join(', ')}`)
  fs.mkdirSync(dirs.out, { recursive: true })
  fs.writeFileSync(path.join(dirs.out, 'index.html'), indexPage(fs.readFileSync(path.join(dirs.live, 'index.html'), 'utf8')))
  console.log(`index: out/configurator/index.html (${counts(pages).join(', ')})`)
}
