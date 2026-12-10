/** Wraps each query word found in the text in <mark>. */
export function HighlightTerms({ text, query }: { text: string; query: string }) {
  const terms = query.toLowerCase().match(/[a-z0-9+#.]{2,}/g)
  if (!terms) return <>{text}</>
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const parts = text.split(new RegExp(`(${escaped.join('|')})`, 'gi'))
  return <>{parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>
}
