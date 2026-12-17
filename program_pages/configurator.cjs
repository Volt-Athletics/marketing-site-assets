const fs = require('fs')
const path = require('path')
const L = require('./site_lookup.js')
const P = require('./page_render.js')
const { closingDiv, replaceDiv, replaceOnce } = require('./shell.cjs')
const SEO = require('./seo.cjs')
const { root, dirs, readJson, config, gidsOf, pages, shellSlug, versioned } = require('./lib.cjs')

const SCRIPTS = ['site_lookup.js', 'page_render.js', 'configurator.js']
const LOCAL = { images: '../images/', data: (gid) => versioned(`data/${gid}.json`) }

const GROUP_TAGLINE = { 'Athletic Performance': 'Sport-specific Program', 'Strength & Fitness': 'Fitness Program', 'Tactical Readiness': 'Tactical Program' }

function formatDate(isoDay) {
  return new Date(`${isoDay}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

function focusList(meta, title) {
  return meta.focus_lists.find((l) => l.title === title)
}

function withGoalCards(html, goals, images) {
  let index = 0
  return html.replace(/<img[^>]*class="(column-grid-cards-icon[^"]*)"[^>]*\/?>(<div class="column-grid-cards-copy">)<h3 class="heading-6">[\s\S]*?<\/h3><div class="body-text([^"]*)">[\s\S]*?<\/div>/g, (match, iconClass, copyOpen, variantClass) => {
    const item = goals.items[index++]
    if (!item) return match
    return `<span class="${iconClass} goal-badge" aria-hidden="true"><img src="${P.esc(images + item.icon)}" width="34" height="34" alt=""></span>${copyOpen}<h3 class="heading-6">${P.esc(item.title)}</h3><div class="body-text${variantClass}">${P.esc(item.description)}</div>`
  })
}

function withoutEmptyCardLinks(html) {
  return html.replace(/<a href="#"(?: target="_blank")? (class="column-grid-cards-card[^"]*")([^>]*)>([\s\S]*?)<\/a>/g, '<div $1$2>$3</div>')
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

function barLayout(programGroups) {
  const durationOnSecondRow = programGroups >= 3
  const columns = durationOnSecondRow ? programGroups : Math.max(programGroups + 1, 2)
  return `style="--cols:${columns}" data-duration-row="${durationOnSecondRow ? 2 : 1}"`
}

function configuratorForm(program, data, variant, week, state, assets) {
  const tiers = program.tiers && Object.fromEntries(Object.entries(program.tiers).map(([tier, gid]) => [tier, assets.data(gid)]))
  const tierNames = tiers && Object.keys(tiers)
  const attributes = [
    `data-src="${assets.data(program.gid)}"`,
    `data-images="${assets.images}"`,
    `data-state="${P.esc(JSON.stringify(state))}"`,
    tiers ? `data-tiers="${P.esc(JSON.stringify(tiers))}"` : '',
    barLayout(data.dims.length + (tiers ? 1 : 0)),
  ].filter(Boolean).join(' ')
  const picker = P.pickerHtml(data, { dims: variant.dims, bucket: variant.bucket, tier: tierNames && tierNames[0], tiers: tierNames }, week)
  return `<form class="configurator pill-blocks" id="configurator" ${attributes} onsubmit="return false">${picker}</form>`
}

function weekFooter(data, variant, week) {
  return `<div class="week-footer"><div id="plan-caption">${P.planCaption(week, variant.bucket)}</div><p class="week-updated">Sample week updated ${formatDate(data.source.updated)}</p></div>`
}

function configuratorPage(shell, program, data, state, assets = LOCAL) {
  const meta = data.meta
  const variant = L.findVariant(data, state.dims)
  const week = L.weekFor(variant, variant.dpw, variant.bucket, data.program.plan_weeks)
  const goals = focusList(meta, 'Program Goals')
  const injury = focusList(meta, 'Injury Prevention')
  const stack = focusList(meta, 'Training Stack')

  let html = shell
    .replace(/<script>\s*document\.addEventListener\("DOMContentLoaded"[\s\S]*?<\/script>/, '')
    .replace(/<div\s+data-program-preview-url="[^"]*"\s+style="display: none;"\s*><\/div>/, '')
  html = replaceOnce(html, /<div class="tagline">Sport-specific Program<\/div>/, `<div class="tagline">${GROUP_TAGLINE[program.group]}</div>`, 'hero label')
  if (!program.keep_page_copy) html = replaceOnce(html, /(<div class="hero-three-tagline-copy"><div class="heading">[^<]*<\/div><div class="body-text">)[\s\S]*?(<\/div>)/, `$1${P.esc(meta.description)}$2`, 'hero copy')
  const heroEnd = html.indexOf('<div class="bg-text-section">')
  const containerClose = html.lastIndexOf('</div>', heroEnd)
  html = `${html.slice(0, containerClose)}${P.emphasisHtml(meta)}${html.slice(containerClose)}`
  if (goals && !program.keep_page_copy) html = withGoalCards(html, goals, assets.images)
  html = withoutEmptyCardLinks(html)
  html = replaceOnce(html, /(<div class="slider-title"><div class="heading-2">Your first week<\/div><div class="body-text">)[\s\S]*?(<\/div>)/, `$1Pick your schedule, season and focus to see a sample week of the Volt ${P.esc(program.label)} training program set up for you.$2`, 'week summary')
  html = replaceOnce(html, /<div class="slider-list-wrapper">/, `<div class="pp-config">${configuratorForm(program, data, variant, week, state, assets)}<div id="plan" class="plan-outline">${P.planTimeline(variant, week.planWeeks)}</div><div class="slider-list-wrapper" data-slider-bound="1">`, 'slider')
  html = replaceDiv(html, '<div class="slider-list">', `<div class="slider-list pp-week" id="week">${P.weekHtml(week, data.moves, { imageBase: assets.images, female: variant.dims.Anatomy === 'Female' })}</div>`)
  if (stack) html = sectionCopy(html, /<div class="heading-2">Program options(<br\/>)?<\/div>/, 'Training stack', stack, '<div class="pill-blocks">', `<div class="focus-rows stack-rows">${P.focusRows(stack, assets.images)}</div>`)
  if (injury) html = sectionCopy(html, /<div class="heading-2">[^<]*injury mitigation[^<]*<\/div>/i, `${program.label} injury prevention`, injury, '<div class="pill-block injury-mitigation">', `<div class="focus-rows">${P.focusRows(injury, assets.images)}</div>`, program.keep_page_copy)
  const sliderEnd = closingDiv(html, html.indexOf('<div class="slider-list-wrapper"'))
  html = `${html.slice(0, sliderEnd)}${weekFooter(data, variant, week)}</div>${SEO.actionSection(program)}${html.slice(sliderEnd)}`
  const contentEnd = closingDiv(html, html.indexOf('<div class="modal-content">')) - '</div>'.length
  html = `${html.slice(0, contentEnd)}${SEO.teamsSection(program, data)}${html.slice(contentEnd)}`
  html = html.replace('<footer class="footer', `${SEO.relatedSection(program)}<footer class="footer`)
  html = SEO.heroActions(html, program)
  return SEO.withHeadings(SEO.withHead(html, program, data, data.source.updated), program)
}

function previewPage(shell, program, data, state) {
  const html = SEO.asPreview(configuratorPage(shell, program, data, state))
  return html.replace('</body>', `${SCRIPTS.map((f) => `<script src="${versioned(f)}"></script>`).join('')}</body>`)
}

const defaultState = (program, data) => P.defaultState(data, { ...config.defaults, ...program.defaults })

module.exports = { configuratorPage, borrowedShell, defaultState, SCRIPTS }

if (require.main === module) build(process.argv.slice(2))

function build(keys) {
  if (!keys.length) fs.rmSync(dirs.out, { recursive: true, force: true })
  fs.rmSync(path.join(dirs.out, 'data'), { recursive: true, force: true })
  fs.rmSync(path.join(dirs.out, '..', 'images'), { recursive: true, force: true })
  fs.mkdirSync(path.join(dirs.out, 'data'), { recursive: true })
  fs.cpSync(dirs.images, path.join(dirs.out, '..', 'images'), { recursive: true })
  for (const file of [...SCRIPTS, 'configurator.css']) fs.copyFileSync(path.join(root, file), path.join(dirs.out, file))
  for (const gid of gidsOf(pages)) fs.copyFileSync(path.join(dirs.data, `${gid}.json`), path.join(dirs.out, 'data', `${gid}.json`))
  for (const program of pages.filter((p) => !keys.length || keys.includes(p.key))) {
    const data = readJson(path.join(dirs.data, `${program.gid}.json`))
    fs.writeFileSync(path.join(dirs.out, `${program.key}.html`), previewPage(borrowedShell(program), program, data, defaultState(program, data)))
    console.log(`${program.key}: out/configurator/${program.key}.html`)
  }
}
