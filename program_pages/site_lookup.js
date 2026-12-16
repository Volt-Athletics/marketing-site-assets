(function (root) {
  function findVariant(data, dims) {
    return data.variants.find((v) => Object.entries(dims).every(([k, value]) => v.dims[k] === value))
  }

  function nearest(supported, target) {
    return supported.slice().sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)[0]
  }

  function weekFor(variant, daysPerWeek, bucket, planWeeks) {
    const lengths = Object.keys(variant.plans).map(Number).sort((a, b) => a - b)
    const length = nearest(lengths, planWeeks)
    const firstWeek = (variant.plans[String(length)] || [])[0]
    const startSeed = firstWeek ? firstWeek[3] : variant.seed
    const start = startSeed !== variant.seed && variant.otherStarts[String(startSeed)] ? variant.otherStarts[String(startSeed)] : variant
    const supported = Object.keys(start.weeks).map(Number).sort((a, b) => a - b)
    const days = nearest(supported, daysPerWeek)
    const builtDays = start.days[bucket]
    if (!builtDays) throw new Error(`${variant.name}: no days built for ${bucket}`)
    return {
      days,
      supported,
      planWeeks: length,
      lengths,
      plans: start.weeks[String(days)].map((seedDay, i) => ({ dayNumber: i + 1, ...builtDays[String(seedDay)] })),
    }
  }

  const api = { findVariant, weekFor }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.SiteLookup = api
})(typeof window !== 'undefined' ? window : globalThis)
