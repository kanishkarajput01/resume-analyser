import { contentWords } from '../lib/text.js'

/** Small in-memory BM25 keyword index. Catches exact terms (e.g. "GraphQL") that embeddings can blur. */
export class Bm25 {
  private docs: { id: string; tf: Map<string, number>; len: number }[] = []
  private df = new Map<string, number>()
  private avgLen = 0

  constructor(items: { id: string; text: string }[], private k1 = 1.5, private b = 0.75) {
    for (const { id, text } of items) {
      const words = contentWords(text)
      const tf = new Map<string, number>()
      for (const w of words) tf.set(w, (tf.get(w) ?? 0) + 1)
      for (const w of tf.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1)
      this.docs.push({ id, tf, len: words.length })
    }
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / (this.docs.length || 1)
  }

  search(query: string, k: number): { id: string; score: number }[] {
    const terms = [...new Set(contentWords(query))]
    const n = this.docs.length
    return this.docs
      .map((d) => {
        let score = 0
        for (const t of terms) {
          const f = d.tf.get(t)
          if (!f) continue
          const df = this.df.get(t) ?? 0
          const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5))
          score += (idf * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / this.avgLen))
        }
        return { id: d.id, score }
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
  }
}
