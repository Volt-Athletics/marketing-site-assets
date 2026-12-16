function closingDiv(html, start) {
  const tag = /<div\b|<\/div>/g
  tag.lastIndex = start
  let depth = 0
  let match
  while ((match = tag.exec(html))) {
    depth += match[0] === '</div>' ? -1 : 1
    if (depth === 0) return tag.lastIndex
  }
  throw new Error('unbalanced div')
}

function replaceDiv(html, opening, replacement, from = 0) {
  const start = html.indexOf(opening, from)
  if (start < 0) throw new Error(`shell has no ${opening}`)
  return `${html.slice(0, start)}${replacement}${html.slice(closingDiv(html, start))}`
}

function replaceOnce(html, pattern, replacement, what) {
  if (!pattern.test(html)) throw new Error(`shell has no ${what}`)
  return html.replace(pattern, replacement)
}

module.exports = { closingDiv, replaceDiv, replaceOnce }
