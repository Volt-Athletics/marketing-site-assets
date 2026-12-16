(function (root) {
  const BLOCK_COLOR = { WARMUP: '#FFAA65', PRIMER: '#F9545F', CONDITIONING: '#2DD19A', WORKOUT: '#398DFA', FINISHER: '#4ED4FE', STAND_ALONE: '#D57DF3', DRILL: '#FFD06E' }
  const DEFAULT_COLOR = '#8E9AAF'
  const FOCUS_COLOR = { category_stack: '#FF6A00', category_performance: '#FF3510' }
  const EMPHASIS_RAMP = ['#00eaff', '#00ffc8', '#80e163', '#ffc400', '#ff9700', '#ff6a00', '#ff3510']
  const FOCUS_ICON = {
    focus_warmup: 'warm-up',
    focus_primer: 'activity-type-primer',
    focus_finisher: 'activity-type-finisher',
    focus_conditioning: 'activity-type-conditioning',
    focus_drill: 'activity-type-drill',
    category_injury: 'zap',
  }
  const BLOCK_ICON = { WARMUP: 'warm-up', PRIMER: 'activity-type-primer', DRILL: 'activity-type-drill', FINISHER: 'activity-type-finisher', CONDITIONING: 'activity-type-conditioning' }
  const BLOCK_ORDER = ['WARMUP', 'PRIMER', 'DRILL', 'WORKOUT', 'STAND_ALONE', 'FINISHER', 'CONDITIONING']
  const DIMENSION_LABEL = { Split: 'Training Focus', Season: 'Seasons' }
  const OPTION_SUFFIX = { Split: ' Focus' }
  const HELP_DIMENSIONS = new Set(['Position', 'Event', 'Equipment'])

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/([a-z])([a-z']*)/g, (_, a, b) => a.toUpperCase() + b) : s)

  const activityIcon = (imageBase, name) => `${imageBase}activity/${name}.png`

  function titleAndMinutes(block, look, duration = `${block.minutes} min`) {
    const icon = activityIcon(look.imageBase, BLOCK_ICON[block.sub] || 'zap')
    return `<div class="title-and-duration"><img class="block-icon" src="${esc(icon)}" width="20" height="20" alt=""><div class="training-days-activity-title">${esc(titleCase(block.name))}</div><div class="training-days-duration">${esc(duration)}</div></div>`
  }

  function activityRow(block, look) {
    const color = BLOCK_COLOR[block.sub] || DEFAULT_COLOR
    return `<div class="activity"><div class="training-days-activity-wrapper" style="border-left-color:${color}">${titleAndMinutes(block, look)}</div></div>`
  }

  function thumb(move, look) {
    const [, image, imageFemale] = move
    const file = (look.female && imageFemale) || image
    return file ? `<img src="${esc(look.imageBase + file)}" loading="lazy" width="56" height="56" alt="${esc(move[0])}" class="training-days-thumb">` : ''
  }

  function workoutBlock(block, moves, look) {
    const rows = block.groupings
      .flatMap((g) => g.movements)
      .map((m) => `<div class="training-days-movement-wrapper"><div class="frame-24">${thumb(moves[m.n], look)}<div class="training-days-movement">${esc(moves[m.n][0])}</div></div><div class="training-days-sets">${esc(m.label)}</div></div>`)
      .join('')
    return `<div class="activity-2"><div class="content-container-2">${titleAndMinutes(block, look)}<div class="training-days-movement-ist">${rows}</div></div></div>`
  }

  function optionalRow(block, look) {
    return `<div class="activity is-optional"><div class="training-days-activity-wrapper">${titleAndMinutes(block, look, 'Optional')}</div></div>`
  }

  function withOptional(blocks, skipped) {
    const rank = (b) => {
      const at = BLOCK_ORDER.indexOf(b.sub)
      return at < 0 ? BLOCK_ORDER.indexOf('WORKOUT') : at
    }
    const merged = blocks.map((b) => ({ block: b, optional: false }))
    for (const s of skipped || []) {
      let at = merged.length
      while (at > 0 && rank(merged[at - 1].block) > rank(s)) at -= 1
      merged.splice(at, 0, { block: s, optional: true })
    }
    return merged
  }

  function dayCard(plan, moves, look) {
    let workoutPlaced = false
    const blocks = withOptional(plan.blocks, plan.skipped).map(({ block, optional }) => {
      if (optional) return optionalRow(block, look)
      if (block.sub === 'WORKOUT' && !workoutPlaced) {
        workoutPlaced = true
        return workoutBlock(block, moves, look)
      }
      return activityRow(block, look)
    })
    return `<div class="slider-card"><div class="training-days"><div class="training-days-day"><div class="text">Day ${plan.dayNumber}</div></div>${blocks.join('')}</div></div>`
  }

  function weekHtml(week, moves, look) {
    return week.plans.map((p) => dayCard(p, moves, look)).join('')
  }

  function pillGroup(group, legend, options, selected, help) {
    const pills = options
      .map((o) => {
        const on = String(o.value) === String(selected)
        return `<button type="button" role="listitem" class="option-pill${on ? ' is-selected' : ''}" data-group="${esc(group)}" data-value="${esc(o.value)}" aria-pressed="${on}"><span class="option-pill-text">${esc(o.label)}</span></button>`
      })
      .join('')
    const helpText = help ? `<p class="pill-help">${esc(help)}</p>` : ''
    return `<div class="pill-block"><div class="body-text bold">${esc(legend)}</div><div role="list" class="option-pills">${pills}</div>${helpText}</div>`
  }

  const BLOCK_TYPE_BARS = { HYPERTROPHY: '#14B5E8', STRENGTH_CAPACITY: '#0967E1', STRENGTH: '#FF9238', MAX_STRENGTH: '#FE404D', POWER: '#0099B8', FOUNDATION: '#CB57F3', SPEED: '#26AE80', MUSCULAR_ENDURANCE: '#81AE26', UNLOAD: '#A7A8AD', OFF: '#3C3D41' }
  const barColor = (blockType) => BLOCK_TYPE_BARS[blockType] || BLOCK_TYPE_BARS.UNLOAD
  const INTENSITY_HEIGHT = { 1: 40, 2: 65, 3: 85, 4: 100 }

  function phases(plan) {
    const out = []
    plan.forEach(([label, , blockType], i) => {
      const last = out[out.length - 1]
      if (last && last.label === label) last.to = i + 1
      else out.push({ label, blockType, from: i + 1, to: i + 1 })
    })
    return out
  }

  function planTimeline(variant, length) {
    const plan = variant.plans[String(length)]
    if (!plan || !plan.length) return ''
    const bars = plan
      .map(([label, intensity, blockType], i) => `<i class="plan-bar${i === 0 ? ' is-current' : ''}" style="--c:${barColor(blockType)};--h:${INTENSITY_HEIGHT[intensity] || 50}%" title="Week ${i + 1} · ${esc(label)}"></i>`)
      .join('')
    const labels = phases(plan)
      .map((p) => `<span class="plan-phase" style="--c:${barColor(p.blockType)};grid-column:${p.from} / ${p.to + 1}"><b>${esc(p.label)}</b>${p.from === p.to ? `Wk ${p.from}` : `Wk ${p.from}–${p.to}`}</span>`)
      .join('')
    const n = plan.length
    return `<div class="body-text bold">How your ${n} weeks progress</div><div class="plan-timeline" style="--n:${n}" aria-label="${n}-week plan by training phase"><div class="plan-bars">${bars}</div><div class="plan-phases">${labels}</div></div>`
  }

  function listJoin(items) {
    return items.length < 3 ? items.join(' to ') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
  }

  function planCaption(variant, week, bucket) {
    const exercises = week.plans.reduce((sum, p) => sum + p.blocks.filter((b) => b.sub === 'WORKOUT').reduce((n, b) => n + b.groupings.reduce((m, g) => m + g.movements.length, 0), 0), 0)
    const order = phases(variant.plans[String(week.planWeeks)] || []).map((p) => p.label).filter((label, i, all) => all.indexOf(label) === i)
    const arc = order.length > 1 ? ` The plan moves through ${listJoin(order)}.` : order.length ? ` Every week is ${order[0]}.` : ''
    return `<p class="week-caption"><strong>Week 1 of a ${week.planWeeks}-week plan: ${week.days} sessions of ${bucket.replace("-", "–")} minutes and ${exercises} workout exercises.</strong>${arc}</p>`
  }

  function pickerHtml(data, state, week) {
    const descriptions = (data.meta && data.meta.dimension_descriptions) || {}
    const dims = data.dims.map((d) => {
      const selected = state.dims[d.name]
      const help = HELP_DIMENSIONS.has(d.name) && descriptions[d.name] && descriptions[d.name].options[selected]
      const suffix = OPTION_SUFFIX[d.name] || ''
      return pillGroup(`dim:${d.name}`, DIMENSION_LABEL[d.name] || d.name, d.options.map((o) => ({ value: o, label: o + suffix })), selected, help)
    })
    const length = pillGroup('bucket', 'Workout Duration', data.program.buckets.map((b) => ({ value: b, label: `${b} Min` })), state.bucket)
    const days = pillGroup('days', 'Days Per Week', week.supported.map((n) => ({ value: n, label: `${n} ${n === 1 ? 'Day' : 'Days'}` })), week.days)
    const range = data.program.plan_length_weeks
    const lengthHelp = range ? `Shown here as examples. Pick any length from ${range[0]} to ${range[1]} weeks, or match it to your season dates, when you sign up.` : ''
    const weeks = pillGroup('weeks', 'Program Length', week.lengths.map((n) => ({ value: n, label: `${n} Weeks` })), week.planWeeks, lengthHelp)
    const tier = state.tiers ? pillGroup('tier', 'Tier', state.tiers.map((t) => ({ value: t, label: t })), state.tier, data.meta && data.meta.description) : ''
    return [tier, days, length, ...dims, weeks].join('')
  }

  function emphasisHtml(meta) {
    if (!meta || !meta.emphases.length) return ''
    const max = meta.emphasis_max
    const rows = meta.emphases
      .map((e) => {
        const segments = Array.from({ length: max }, (_, i) => {
          const color = EMPHASIS_RAMP[Math.round((i / Math.max(1, max - 1)) * (EMPHASIS_RAMP.length - 1))]
          return i < e.grade ? `<i class="emph-seg is-lit" style="--c:${color}"></i>` : '<i class="emph-seg"></i>'
        }).join('')
        return `<div class="emph-row"><span class="emph-name">${esc(e.name)}</span><span class="emph-bar" aria-hidden="true">${segments}</span><span class="emph-grade">${e.grade} of ${max}</span></div>`
      })
      .join('')
    return `<div class="emph-panel"><div class="body-text bold">Program emphasis</div>${rows}</div>`
  }

  function focusCopy(item) {
    return `<div class="focus-copy"><h3 class="focus-title">${esc(item.title)}</h3><p class="focus-desc">${esc(item.description)}</p></div>`
  }

  function focusMark(item, imageBase) {
    const icon = FOCUS_ICON[item.color]
    if (icon) return `<img class="focus-icon" src="${esc(activityIcon(imageBase, icon))}" width="24" height="24" alt="">`
    if (item.icon) return `<img class="focus-icon is-art" src="${esc(imageBase + item.icon)}" width="40" height="40" alt="">`
    const color = FOCUS_COLOR[item.color]
    return color ? `<i class="focus-swatch" style="--c:${color}" aria-hidden="true"></i>` : ''
  }

  function focusRows(list, imageBase) {
    return list.items
      .map((item) => {
        const mark = focusMark(item, imageBase)
        return `<div class="focus-item${mark ? ' has-mark' : ''}">${mark}${focusCopy(item)}</div>`
      })
      .join('')
  }

  function defaultState(data, overrides) {
    const dims = {}
    for (const d of data.dims) dims[d.name] = (overrides && overrides[d.name]) || d.options[0]
    return { dims }
  }

  const api = { esc, planCaption, planTimeline, weekHtml, pickerHtml, emphasisHtml, focusRows, defaultState }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.PageRender = api
})(typeof window !== 'undefined' ? window : globalThis)
