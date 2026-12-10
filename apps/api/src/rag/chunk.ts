import { Document } from '@langchain/core/documents'
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters'
import type { Section } from '@ra/shared'

export type ChunkMeta = { chunkId: string; section: string; text: string; start: number; end: number }

const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 400, chunkOverlap: 60 })

/**
 * Section-aware chunking: split each section on its own (so a chunk never mixes two jobs),
 * then record each chunk's character offsets in the full resume for "jump to passage".
 * The section name is prepended to the embedded text so "where did I study" finds Education.
 */
export async function chunkSections(fullText: string, sections: Section[]): Promise<Document<ChunkMeta>[]> {
  const docs: Document<ChunkMeta>[] = []
  for (const section of sections) {
    const sectionStart = fullText.indexOf(section.text, section.start)
    const pieces = await splitter.splitText(section.text)
    let cursor = 0
    for (const piece of pieces) {
      const local = section.text.indexOf(piece, cursor)
      const start = sectionStart + Math.max(local, 0)
      cursor = Math.max(local, 0) + 1
      const metadata: ChunkMeta = {
        chunkId: `c${docs.length + 1}`,
        section: section.name,
        text: piece,
        start,
        end: start + piece.length,
      }
      docs.push(new Document({ pageContent: `${section.name}: ${piece}`, metadata }))
    }
  }
  return docs
}
