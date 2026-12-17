(function () {
  if (new URLSearchParams(location.search).get('audience') === 'teams') document.documentElement.classList.add('for-teams')
  if (window.self !== window.top) {
    document.documentElement.classList.add('in-modal')
    document.querySelectorAll('a[href]:not([href^="#"])').forEach((link) => link.setAttribute('target', '_top'))
  }
  const form = document.getElementById('configurator')
  if (!form) return
  const week = document.getElementById('week')
  const planOutline = document.getElementById('plan')
  const planCaption = document.getElementById('plan-caption')
  const tiers = form.dataset.tiers ? JSON.parse(form.dataset.tiers) : null
  const tierNames = tiers && Object.keys(tiers)
  const state = { dims: JSON.parse(form.dataset.state).dims, days: null, bucket: null, weeks: null, tier: tierNames ? tierNames[0] : null }
  let data = null
  const cache = {}

  const slug = (value) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  const updated = document.createElement('button')
  updated.type = 'button'
  updated.className = 'week-updated-pill'
  updated.innerHTML = 'Your week updated <span aria-hidden="true">↓</span>'
  updated.hidden = true
  document.body.appendChild(updated)
  updated.addEventListener('click', () => {
    updated.hidden = true
    const stuckBarBottom = parseFloat(getComputedStyle(form).top) + form.offsetHeight
    window.scrollTo({ top: week.getBoundingClientRect().top + window.scrollY - stuckBarBottom - 16, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  })
  let hideTimer = null
  let shownAt = 0
  window.addEventListener('scroll', () => {
    if (!updated.hidden && Math.abs(window.scrollY - shownAt) > 40) updated.hidden = true
  }, { passive: true })
  new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) updated.hidden = true
  }).observe(week)

  const HIGHLIGHTED = [
    ['.training-days-movement-wrapper', (row) => row.querySelector('.training-days-movement').textContent],
    ['.title-and-duration', (row) => `${row.querySelector('.training-days-activity-title').textContent}${row.closest('.is-optional') ? ' (optional)' : ''}`],
  ]

  function rowNames(card, [rowSelector, nameOf]) {
    return [...card.querySelectorAll(rowSelector)].map((row) => [row, nameOf(row)])
  }

  function weekNames() {
    return [...week.querySelectorAll('.slider-card')].map((card) => new Set(HIGHLIGHTED.flatMap((kind) => rowNames(card, kind).map(([, name]) => name))))
  }

  function announce(before) {
    const after = [...week.querySelectorAll('.slider-card')]
    after.forEach((card, i) => {
      card.classList.add('is-entering')
      card.style.setProperty('--i', i)
      for (const [row, name] of HIGHLIGHTED.flatMap((kind) => rowNames(card, kind))) {
        if (!before[i] || !before[i].has(name)) row.classList.add('is-changed')
      }
    })
    const rect = week.getBoundingClientRect()
    if (rect.top > window.innerHeight || rect.bottom < 0) {
      updated.hidden = false
      const bar = form.getBoundingClientRect()
      const defaultTop = window.innerHeight - 24 - updated.offsetHeight
      updated.style.bottom = bar.top < window.innerHeight && bar.bottom > defaultTop ? `${window.innerHeight - bar.top + 12}px` : ''
      shownAt = window.scrollY
      clearTimeout(hideTimer)
      hideTimer = setTimeout(() => (updated.hidden = true), 6000)
    }
  }

  const nav = week.closest('.slider-list-wrapper').parentElement.querySelector('.slider-nav')
  const dots = nav && nav.querySelector('.slider-dots')
  const [prevArrow, nextArrow] = nav ? nav.querySelectorAll('.slider-arrow') : []

  function pageCount() {
    return Math.max(1, Math.ceil((week.scrollWidth - 1) / week.clientWidth))
  }

  function currentPage() {
    const last = week.scrollWidth - week.clientWidth
    return last > 0 && week.scrollLeft >= last - 2 ? pageCount() - 1 : Math.round(week.scrollLeft / week.clientWidth)
  }

  function goToPage(page) {
    week.scrollTo({ left: Math.max(0, Math.min(page, pageCount() - 1)) * week.clientWidth, behavior: 'smooth' })
  }

  function markPage() {
    if (!dots) return
    const page = currentPage()
    dots.querySelectorAll('.week-dot').forEach((dot, i) => dot.classList.toggle('is-current', i === page))
  }

  function buildPager() {
    if (!nav) return
    const pages = pageCount()
    nav.style.display = pages > 1 ? '' : 'none'
    if (dots) dots.innerHTML = Array.from({ length: pages }, (_, i) => `<button type="button" class="week-dot" data-page="${i}" aria-label="Show days, page ${i + 1} of ${pages}"></button>`).join('')
    markPage()
  }

  if (nav) {
    if (prevArrow) prevArrow.addEventListener('click', () => goToPage(currentPage() - 1))
    if (nextArrow) nextArrow.addEventListener('click', () => goToPage(currentPage() + 1))
    if (dots) dots.addEventListener('click', (event) => event.target.dataset.page && goToPage(Number(event.target.dataset.page)))
    week.addEventListener('scroll', markPage, { passive: true })
    window.addEventListener('resize', buildPager)
    buildPager()
  }

  function paint() {
    const before = weekNames()
    const variant = SiteLookup.findVariant(data, state.dims)
    const bucket = state.bucket || variant.bucket
    const plan = SiteLookup.weekFor(variant, state.days || variant.dpw, bucket, state.weeks || data.program.plan_weeks)
    form.innerHTML = PageRender.pickerHtml(data, { dims: state.dims, bucket, tier: state.tier, tiers: tierNames }, plan)
    week.innerHTML = PageRender.weekHtml(plan, data.moves, { imageBase: form.dataset.images, female: state.dims.Anatomy === 'Female' })
    week.scrollLeft = 0
    buildPager()
    if (planOutline) planOutline.innerHTML = PageRender.planTimeline(variant, plan.planWeeks)
    if (planCaption) planCaption.innerHTML = PageRender.planCaption(plan, bucket)
    return before
  }

  function writeUrl() {
    const params = new URLSearchParams(location.search)
    const setOrDrop = (name, value) => (value ? params.set(name, value) : params.delete(name))
    for (const [name, value] of Object.entries(state.dims)) params.set(slug(name), slug(value))
    setOrDrop('days', state.days)
    setOrDrop('length', state.bucket)
    setOrDrop('weeks', state.weeks)
    setOrDrop('tier', tierNames && state.tier !== tierNames[0] && slug(state.tier))
    history.replaceState(null, '', `${location.pathname}?${params}`)
  }

  function readUrl() {
    const params = new URLSearchParams(location.search)
    let changed = false
    for (const dim of data.dims) {
      const wanted = params.get(slug(dim.name))
      const match = wanted && dim.options.find((o) => slug(o) === wanted)
      if (match) {
        state.dims[dim.name] = match
        changed = true
      }
    }
    if (Number(params.get('days'))) {
      state.days = Number(params.get('days'))
      changed = true
    }
    if (Number(params.get('weeks'))) {
      state.weeks = Number(params.get('weeks'))
      changed = true
    }
    if (data.program.buckets.includes(params.get('length'))) {
      state.bucket = params.get('length')
      changed = true
    }
    return changed && SiteLookup.findVariant(data, state.dims)
  }

  const currentSrc = () => (tiers ? tiers[state.tier] : form.dataset.src)

  function load() {
    const src = currentSrc()
    cache[src] =
      cache[src] ||
      fetch(src)
        .then((r) => {
          if (!r.ok) throw new Error(`${src}: HTTP ${r.status}`)
          return r.json()
        })
        .then((json) => {
          form.classList.add('is-ready')
          return json
        })
        .catch((error) => {
          delete cache[src]
          throw error
        })
    return cache[src].then((json) => {
      if (src === currentSrc()) data = json
    })
  }

  function switchTier(tier) {
    state.tier = tier
    state.days = state.bucket = state.weeks = null
    return load().then(() => {
      for (const dim of data.dims) if (!dim.options.includes(state.dims[dim.name])) delete state.dims[dim.name]
      state.dims = { ...(SiteLookup.findVariant(data, state.dims) || data.variants[0]).dims }
    })
  }

  function choose(pill) {
    const group = pill.dataset.group
    const value = pill.dataset.value
    if (group === 'tier') return switchTier(value).then(() => finish(group, value))
    if (group.startsWith('dim:')) state.dims[group.slice(4)] = value
    else if (group === 'days') state.days = Number(value)
    else if (group === 'bucket') state.bucket = value
    else if (group === 'weeks') state.weeks = Number(value)
    finish(group, value)
  }

  function finish(group, value) {
    announce(paint())
    writeUrl()
    const again = form.querySelector(`[data-group="${CSS.escape(group)}"][data-value="${CSS.escape(value)}"]`)
    if (again) again.focus({ preventScroll: true })
  }

  form.addEventListener('click', (event) => {
    const pill = event.target.closest('[data-group]')
    if (!pill) return
    for (const option of form.querySelectorAll(`[data-group="${CSS.escape(pill.dataset.group)}"]`)) {
      option.classList.toggle('is-selected', option === pill)
      option.setAttribute('aria-pressed', option === pill)
    }
    load().then(() => choose(pill))
  })
  form.addEventListener('pointerover', () => load(), { once: true })
  form.addEventListener('focusin', () => load(), { once: true })

  const wantedTier = tierNames && tierNames.find((t) => slug(t) === new URLSearchParams(location.search).get('tier'))
  if (wantedTier) switchTier(wantedTier).then(() => (readUrl(), paint()))
  else if (location.search) load().then(() => readUrl() && paint())
})()
