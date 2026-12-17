const P = require('./page_render.js')
const { pageSlug, pages, versioned } = require('./lib.cjs')

const SITE = 'https://voltathletics.com'
const PATH_NOUN = { Position: 'position', Event: 'event', Equipment: 'equipment' }

const pageUrl = (program) => `${SITE}/training-programs/${pageSlug(program)}`

function rangeOf(numbers) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b)
  return sorted.length === 1 ? `${sorted[0]}` : `${sorted[0]}–${sorted[sorted.length - 1]}`
}

function facts(data) {
  const days = data.variants.flatMap((v) => Object.keys(v.weeks).map(Number))
  const minutes = data.program.buckets.flatMap((b) => b.split('-').map(Number))
  const season = data.dims.find((d) => d.name === 'Season')
  const paths = data.dims.find((d) => PATH_NOUN[d.name])
  return {
    days: rangeOf(days),
    minutes: rangeOf(minutes),
    seasons: season && season.options.length > 1,
    paths: paths ? `${paths.options.length} ${PATH_NOUN[paths.name]} ${paths.name === 'Equipment' ? 'setups' : 'paths'}` : null,
  }
}

function title(program, data) {
  return `${program.label} Training Program${facts(data).seasons ? ': Off-Season & In-Season' : ''} | Volt`
}

function description(program, data) {
  const f = facts(data)
  const parts = [f.paths, `${f.days} days a week`, `${f.minutes} minute sessions`, f.seasons ? 'off-season and in-season' : null].filter(Boolean)
  return `Volt's ${program.label} training program: ${parts.join(', ')}. Preview a sample week built for you.`
}

function exercisePlan(program, data, updated) {
  const f = facts(data)
  return {
    '@context': 'https://schema.org',
    '@type': 'ExercisePlan',
    name: `Volt ${program.label} Training Program`,
    description: data.meta.description,
    url: pageUrl(program),
    exerciseType: 'Strength and conditioning',
    activityFrequency: `${f.days} days per week`,
    activityDuration: `${f.minutes} minutes per session`,
    dateModified: updated,
    provider: { '@type': 'Organization', name: 'Volt Athletics', url: SITE },
  }
}

function withMeta(html, title, description) {
  const t = P.esc(title)
  const d = P.esc(description)
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/<meta content="[^"]*" name="description"\/>/, `<meta content="${d}" name="description"/>`)
    .replace(/<meta content="[^"]*" property="og:title"\/>/, `<meta content="${t}" property="og:title"/>`)
    .replace(/<meta content="[^"]*" property="og:description"\/>/, `<meta content="${d}" property="og:description"/>`)
    .replace(/<meta content="[^"]*" name="twitter:title"\/>/, `<meta content="${t}" name="twitter:title"/>`)
    .replace(/<meta content="[^"]*" name="twitter:description"\/>/, `<meta content="${d}" name="twitter:description"/>`)
}

function withHead(html, program, data, updated) {
  const plan = JSON.stringify(exercisePlan(program, data, updated), null, 2)
  return withMeta(withCanonical(html, program), title(program, data), description(program, data))
    .replace(/<script type="application\/ld\+json">\s*\{\s*"@context": "https:\/\/schema.org",\s*"@type": "ExercisePlan"[\s\S]*?<\/script>/, `<script type="application/ld+json">\n${plan}\n</script>`)
}

function withCanonical(html, program) {
  const canonical = `<link href="${pageUrl(program)}" rel="canonical"/>`
  const existing = /<link href="[^"]*" rel="canonical"\/>/
  return existing.test(html) ? html.replace(existing, canonical) : html.replace('</head>', `${canonical}</head>`)
}

const headingsToH2 = (html) => html.replace(/<div class="heading-2">([^<]*)<\/div>/g, '<h2 class="heading-2">$1</h2>')

function withHeadings(html, program) {
  const withH1 = html
    .replace(/<div class="heading">([^<]*)<\/div>/, `<h1 class="heading">Volt ${P.esc(program.label)} Training Program</h1>`)
    .replace(/<div class="heading-2">Your first week<\/div>/, `<h2 class="heading-2">Your first week of ${P.esc(program.label)} training</h2>`)
  return headingsToH2(withH1)
}

function withAltText(html) {
  return html.replace(/<img\b(?![^>]*\balt=)([^>]*?)(\/?)>/g, '<img$1 alt=""$2>')
}

const GENERAL_PROGRAM = 'all-around-athlete'

function relatedPrograms(program) {
  const group = pages.filter((p) => p.group === program.group).sort((a, b) => a.label.localeCompare(b.label))
  const at = group.findIndex((p) => p.key === program.key)
  const neighbours = [-2, -1, 1, 2, 3].map((step) => group[(at + step + group.length * 4) % group.length])
  const general = pages.find((p) => p.key === GENERAL_PROGRAM)
  return [...new Set([...neighbours, general])].filter((p) => p.key !== program.key)
}

function relatedSection(program) {
  const links = relatedPrograms(program)
    .map((p) => `<a class="option-pill related-link" href="/training-programs/${pageSlug(p)}"><span class="option-pill-text">${P.esc(p.label)}</span></a>`)
    .join('')
  return `<section class="related-programs"><h2 class="heading-2">More Volt training programs</h2><div class="option-pills">${links}<a class="option-pill related-link" href="/training-programs"><span class="option-pill-text">All programs</span></a></div></section>`
}

const APP_LINK = 'https://link.volt.app/voltdownload'
const ATHLETE_IMAGE = 'https://cdn.prod.website-files.com/69d6d45dc0e7ca737f576717/6a078e48d716cd88523ed8a0_home-tellsyouwhattolift.avif'
const TEAMS_IMAGE = 'https://cdn.prod.website-files.com/69d6d45dc0e7ca737f576717/6a0387a43d04e15fdc404ca1_easy-to-use-platform.avif'
const APPLE_ICON = 'https://cdn.prod.website-files.com/69d6d45dc0e7ca737f576717/69d73d5aa5ff5e73b5143439_Apple.svg'
const ANDROID_ICON = 'https://cdn.prod.website-files.com/69d6d45dc0e7ca737f576717/69d73d5a78019b6874d357da_android.svg'

function appLink(program, placement) {
  return `${APP_LINK}?~channel=website&~feature=program_page&~campaign=program-${program.key}&~tags=${placement}`
}

const tracking = (program, event, placement) => `plausible-event-name--${event} plausible-event-program--${program.key} plausible-event-placement--${placement}`

function appButton(program, placement) {
  return `<a href="${P.esc(appLink(program, placement))}" target="_blank" class="button-primary app-button ${tracking(program, 'DownloadVoltAppClick', placement)} w-inline-block"><img src="${APPLE_ICON}" loading="lazy" alt=""/><img src="${ANDROID_ICON}" loading="lazy" alt=""/><div class="button-text">Start Your Free Trial</div></a>`
}

function teamLink(program, placement) {
  return `<a href="#teams" class="team-link ${tracking(program, 'program_teams_click', placement)}">Coaching a team or school? <span aria-hidden="true">→</span></a>`
}

function heroActions(html, program) {
  const start = html.indexOf('<a href="/demo" class="button-primary alt w-inline-block">')
  const trial = html.indexOf('<a href="/start-trial"', start)
  if (start < 0 || trial < 0) throw new Error('shell has no hero buttons')
  const end = html.indexOf('</a>', trial) + 4
  const teamButtons = html.slice(start, end).replace(/class="button-/g, 'class="teams-only button-')
  return `${html.slice(0, start)}${appButton(program, 'hero')}${teamLink(program, 'hero')}${teamButtons}${html.slice(end)}`
}

function actionSection(program) {
  const label = P.esc(program.label)
  const image = `<img class="athlete-cta-image" src="${ATHLETE_IMAGE}" loading="lazy" alt="Volt app logging a hex bar deadlift set and calibrating the athlete's one-rep max">`
  const pricing = `<a href="/individuals#pricing" class="team-link ${tracking(program, 'program_pricing_click', 'individuals')}">See plans and pricing <span aria-hidden="true">→</span></a>`
  const quote = '<blockquote class="athlete-cta-quote">“Volt takes care of all the workout planning. I just go to the gym and follow what it says.”<cite>liftingstein, App Store review</cite></blockquote>'
  const copy = [
    '<div class="tagline">The Volt app</div>',
    `<h2 class="heading-2">Get your ${label} program built for you</h2>`,
    '<p class="body-text">Every workout is planned by CSCS-certified strength coaches and fitted to your position, season, schedule and equipment, with video for each of 1,500+ exercises.</p>',
    `<div class="athlete-cta-actions">${appButton(program, 'week')}${pricing}</div>`,
    `<div class="athlete-cta-social"><p class="athlete-cta-proof">Join the 2M+ athletes who have trained with Volt.</p>${quote}</div>`,
  ].join('')
  return `<section class="athlete-cta">${image}<div class="athlete-cta-copy">${copy}</div></section>`
}

function teamsSection(program, data) {
  const f = facts(data)
  const label = P.esc(program.label)
  const versions = [f.paths, f.seasons ? 'off-season and in-season' : null].filter(Boolean).join(', ')
  const points = [
    ['Assign it to your whole roster', `Every athlete gets the Volt ${label} program on their own phone, with sessions of ${f.minutes} minutes.`],
    ['Each athlete trains their version', versions ? `Volt builds each athlete's plan from the right path: ${versions}.` : "Volt builds each athlete's plan around their schedule and experience."],
    ['See who trained', 'Follow completion and progress for the whole team from the coach dashboard.'],
  ]
  const rows = points.map(([title, body]) => `<div class="focus-item"><div class="focus-copy"><h3 class="heading-6 focus-title">${title}</h3><p class="focus-desc">${body}</p></div></div>`).join('')
  const actions = [
    `<a href="/demo" class="button-primary w-button ${tracking(program, 'program_demo_click', 'teams')}">Get a Demo</a>`,
    `<a href="/high-school#pricing" class="button-secondary w-button ${tracking(program, 'program_pricing_click', 'high-school')}">High school pricing</a>`,
    `<a href="/college#pricing" class="button-secondary w-button ${tracking(program, 'program_pricing_click', 'college')}">College pricing</a>`,
  ].join('')
  const copy = `<div class="tagline">For coaches and schools</div><h2 class="heading-2">Run ${label} training for your whole team</h2><div class="focus-rows">${rows}</div><div class="teams-actions">${actions}</div>`
  const image = `<img class="teams-image" src="${TEAMS_IMAGE}" loading="lazy" alt="Volt coach dashboard showing a team's training program by week">`
  return `<section class="teams-section" id="teams" data-scroll-time="0.35"><div class="teams-grid"><div class="teams-copy">${copy}</div>${image}</div></section>`
}

function localLinks(html) {
  const keyBySlug = Object.fromEntries(pages.map((p) => [pageSlug(p), p.key]))
  return html
    .replace(/href="\/training-programs\/([a-z0-9-]+)"/g, (match, slug) => (keyBySlug[slug] ? `href="${keyBySlug[slug]}.html"` : match))
    .replace(/href="\/training-programs(#[^"]*)?"/g, (match, hash) => `href="index.html${hash || ''}"`)
}

function asPreview(html) {
  const head = html.replace('<head>', '<head><meta name="robots" content="noindex">').replace('</head>', `<link rel="stylesheet" href="${versioned('configurator.css')}"></head>`)
  return withAltText(localLinks(head))
}

module.exports = { withMeta, withHead, withHeadings, headingsToH2, asPreview, relatedSection, actionSection, teamsSection, heroActions }
