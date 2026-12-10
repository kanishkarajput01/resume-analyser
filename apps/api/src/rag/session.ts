import { randomUUID } from 'node:crypto'
import type { Document } from '@langchain/core/documents'
import { MemoryVectorStore } from '@langchain/classic/vectorstores/memory'
import type { Passage, Section } from '@ra/shared'
import { config } from '../config.js'
import { getEmbeddings } from '../llm/index.js'
import { splitSections } from '../lib/text.js'
import { Bm25 } from './bm25.js'
import { chunkSections, type ChunkMeta } from './chunk.js'

/**
 * One session = one resume, indexed for search. Everything lives in memory and is deleted
 * after 30 minutes without use; nothing is written to disk or a database.
 */
export type Session = {
  id: string
  text: string
  sections: Section[]
  chunks: Document<ChunkMeta>[]
  vectors: MemoryVectorStore
  bm25: Bm25
  expiresAt: number
}

const sessions = new Map<string, Session>()

export async function createSession(text: string): Promise<Session> {
  const sections = splitSections(text)
  const chunks = await chunkSections(text, sections)
  const vectors = await MemoryVectorStore.fromDocuments(chunks, getEmbeddings())
  const bm25 = new Bm25(chunks.map((c) => ({ id: c.metadata.chunkId, text: c.pageContent })))
  const session: Session = {
    id: randomUUID(),
    text,
    sections,
    chunks,
    vectors,
    bm25,
    expiresAt: Date.now() + config.sessionTtlMs,
  }
  sessions.set(session.id, session)
  return session
}

export function getSession(id: string | undefined): Session | undefined {
  const session = id ? sessions.get(id) : undefined
  if (!session) return undefined
  if (session.expiresAt < Date.now()) {
    sessions.delete(session.id)
    return undefined
  }
  session.expiresAt = Date.now() + config.sessionTtlMs
  return session
}

setInterval(() => {
  const now = Date.now()
  for (const [id, s] of sessions) if (s.expiresAt < now) sessions.delete(id)
}, 60_000).unref()

/**
 * Hybrid search: semantic (embeddings) + keyword (BM25), merged with Reciprocal Rank Fusion.
 * RRF uses ranks, not raw scores, so the two very different score scales combine fairly.
 */
export async function hybridSearch(session: Session, query: string, k = 5): Promise<Passage[]> {
  const RRF_K = 60
  const pool = Math.min(10, session.chunks.length)
  const [semantic, keyword] = await Promise.all([
    session.vectors.similaritySearchWithScore(query, pool),
    Promise.resolve(session.bm25.search(query, pool)),
  ])

  const fused = new Map<string, number>()
  semantic.forEach(([doc], rank) => {
    const id = (doc.metadata as ChunkMeta).chunkId
    fused.set(id, (fused.get(id) ?? 0) + 1 / (RRF_K + rank + 1))
  })
  keyword.forEach(({ id }, rank) => fused.set(id, (fused.get(id) ?? 0) + 1 / (RRF_K + rank + 1)))

  const byId = new Map(session.chunks.map((c) => [c.metadata.chunkId, c.metadata]))
  const best = 2 / (RRF_K + 1) // top rank in both lists
  return [...fused.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map(([id, score]) => {
      const m = byId.get(id)!
      return { chunkId: id, section: m.section, text: m.text, start: m.start, end: m.end, score: Math.round((score / best) * 100) / 100 }
    })
}
