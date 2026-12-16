const fs = require('fs')
const path = require('path')
const L = require('./site_lookup.js')
const P = require('./page_render.js')
const { closingDiv, replaceDiv, replaceOnce } = require('./shell.cjs')
const SEO = require('./seo.cjs')
const { root, dirs, readJson, config, gidsOf, pages, shellSlug, versioned } = require('./lib.cjs')

const keys = process.argv.slice(2)
const LOCAL_IMAGES = '../images/'
const SCRIPTS = ['site_lookup.js', 'page_render.js', 'configurator.js']

function formatDate(isoDay) {
  return new Date(`${isoDay}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

function focusList(meta, title) {
  return meta.focus_lists.find((l) => l.title === title)
}

function withGoalCards(html, goals) {
  let index = 0
  return html.replace(/<h3 class="heading-6">[\s\S]*?<\/h3><div class="body-text([^"]*)">[\s\S]*?<\/div>/g, (match, variantClass) => {
    const item = goals.items[index++]
    return item ? `<h3 class="heading-6">${P.esc(item.title)}</h3><div class="body-text${variantClass}">${P.esc(item.description)}</div>` : match
  })
}

function sectionCopy(html, headingPattern, newHeading, list, opening, body, keepCopy = false) {
  const match = headingPattern.exec(html)
  if (!match) return html
  const before = html.slice(0, match.index)
  const after = html
    .slice(match.index)
    .replace(match[0], `<div class="heading-2">${P.esc(newHeading)}</div>`)
    .replace(/(<div class="body-text w-richtext">)<p>[\s\S]*?<\/p>/, (match, open) => (keepCopy ? match : `${open}<p>${P.esc(list.description)}</p>`))
  return before + replaceDiv(after, opening, body)
}

function borrowedShell(program) {
  const html = fs.readFileSync(path.join(dirs.live, `${shellSlug(program)}.html`), 'utf8')
  if (!program.shell) return html
  const donor = config.programs.find((p) => p.webflow_slug === program.shell)
  return html
    .replaceAll(donor.label, program.label)
    .replaceAll(`training-programs/${program.shell}`, `training-programs/${program.slug}`)
    .replaceAll(`data-wf-item-slug="${program.shell}"`, `data-wf-item-slug="${program.slug}"`)
}

function configuratorForm(program, data, variant, week, state) {
  const tiers = program.tiers && Object.fromEntries(Object.entries(program.tiers).map(([tier, gid]) => [tier, versioned(`data/${gid}.json`)]))
  const tierNames = tiers && Object.keys(tiers)
  const attributes = [
    `data-src="${versioned(`data/${program.gid}.json`)}"`,
    `data-images="${LOCAL_IMAGES}"`,
    `data-state="${P.esc(JSON.stringify(state))}"`,
    tiers ? `data-tiers="${P.esc(JSON.stringify(tiers))}"` : '',
  ].filter(Boolean).join(' ')
  const picker = P.pickerHtml(data, { dims: variant.dims, bucket: variant.bucket, tier: tierNames && tierNames[0], tiers: tierNames }, week)
  return `<form class="configurator pill-blocks" id="configurator" ${attributes} onsubmit="return false">${picker}</form>`
}

function planSummary(data, variant, week) {
  const timeline = `<div id="plan" class="plan-outline">${P.planTimeline(variant, week.planWeeks)}</div>`
  const caption = `<div id="plan-caption">${P.planCaption(variant, week, variant.bucket)}</div>`
  return `<div class="plan-summary">${timeline}${caption}<p class="week-updated">Sample week updated ${formatDate(data.source.updated)}</p></div>`
}

function configuratorPage(shell, program, data, state) {
  const meta = data.meta
  const variant = L.findVariant(data, state.dims)
  const week = L.weekFor(variant, variant.dpw, variant.bucket, data.program.plan_weeks)
  const goals = focusList(meta, 'Program Goals')
  const injury = focusList(meta, 'Injury Prevention')
  const stack = focusList(meta, 'Training Stack')

  let html = shell
    .replace(/<script>\s*document\.addEventListener\("DOMContentLoaded"[\s\S]*?<\/script>/, '')
    .replace(/<div\s+data-program-preview-url="[^"]*"\s+style="display: none;"\s*><\/div>/, '')
  if (!program.keep_page_copy) html = replaceOnce(html, /(<div class="hero-three-tagline-copy"><div class="heading">[^<]*<\/div><div class="body-text">)[\s\S]*?(<\/div>)/, `$1${P.esc(meta.description)}$2`, 'hero copy')
  const heroEnd = html.indexOf('<div class="bg-text-section">')
  const containerClose = html.lastIndexOf('</div>', heroEnd)
  html = `${html.slice(0, containerClose)}${P.emphasisHtml(meta)}${html.slice(containerClose)}`
  if (goals && !program.keep_page_copy) html = withGoalCards(html, goals)
  html = replaceOnce(html, /(<div class="slider-title"><div class="heading-2">Your first week<\/div><div class="body-text">)[\s\S]*?(<\/div>)/, `$1Pick your schedule, season and focus to see a sample week of the Volt ${P.esc(program.label)} training program set up for you.$2`, 'week summary')
  html = replaceOnce(html, /<div class="slider-list-wrapper">/, `${configuratorForm(program, data, variant, week, state)}${planSummary(data, variant, week)}<div class="slider-list-wrapper">`, 'slider')
  html = replaceDiv(html, '<div class="slider-list">', `<div class="slider-list" id="week">${P.weekHtml(week, data.moves, { imageBase: LOCAL_IMAGES, female: variant.dims.Anatomy === 'Female' })}</div>`)
  if (stack) html = sectionCopy(html, /<div class="heading-2">Program options(<br\/>)?<\/div>/, 'Training stack', stack, '<div class="pill-blocks">', `<div class="focus-rows">${P.focusRows(stack, LOCAL_IMAGES)}</div>`)
  if (injury) html = sectionCopy(html, /<div class="heading-2">[^<]*injury mitigation[^<]*<\/div>/i, `${program.label} injury prevention`, injury, '<div class="pill-block injury-mitigation">', `<div class="focus-rows">${P.focusRows(injury, LOCAL_IMAGES)}</div>`, program.keep_page_copy)
  const listStart = html.indexOf('<div class="slider-list" id="week">')
  const listEnd = closingDiv(html, listStart)
  html = `${html.slice(0, listEnd)}${SEO.actionSection(program)}${html.slice(listEnd)}`
  html = html.replace('<footer class="footer', `${SEO.teamsSection(program, data)}${SEO.relatedSection(program)}<footer class="footer`)
  html = SEO.heroActions(html, program)
  html = SEO.asPreview(SEO.withHeadings(SEO.withHead(html, program, data, data.source.updated), program))
  return html.replace('</body>', `${SCRIPTS.map((f) => `<script src="${versioned(f)}"></script>`).join('')}</body>`)
}

if (!keys.length) fs.rmSync(dirs.out, { recursive: true, force: true })
fs.rmSync(path.join(dirs.out, 'data'), { recursive: true, force: true })
fs.rmSync(path.join(dirs.out, '..', 'images'), { recursive: true, force: true })
fs.mkdirSync(path.join(dirs.out, 'data'), { recursive: true })
fs.cpSync(dirs.images, path.join(dirs.out, '..', 'images'), { recursive: true })
for (const file of [...SCRIPTS, 'configurator.css']) fs.copyFileSync(path.join(root, file), path.join(dirs.out, file))
for (const gid of gidsOf(pages)) fs.copyFileSync(path.join(dirs.data, `${gid}.json`), path.join(dirs.out, 'data', `${gid}.json`))
for (const program of pages.filter((p) => !keys.length || keys.includes(p.key))) {
  const data = readJson(path.join(dirs.data, `${program.gid}.json`))
  const state = P.defaultState(data, { ...config.defaults, ...program.defaults })
  fs.writeFileSync(path.join(dirs.out, `${program.key}.html`), configuratorPage(borrowedShell(program), program, data, state))
  console.log(`${program.key}: out/configurator/${program.key}.html`)
}
