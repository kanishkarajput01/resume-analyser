import { MAX_FILE_BYTES, MAX_TEXT_CHARS } from '@ra/shared'

export class InputError extends Error {}

const TEXT_TYPES = ['.txt', '.md']

/** Turns an uploaded PDF, DOCX, TXT or MD file into plain text. */
export async function extractText(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new InputError('File is larger than 2 MB.')
  const name = file.name.toLowerCase()
  const buffer = new Uint8Array(await file.arrayBuffer())

  let text: string
  if (name.endsWith('.pdf')) {
    const { extractText: pdfText, getDocumentProxy } = await import('unpdf')
    const pdf = await getDocumentProxy(buffer)
    const { text: pages } = await pdfText(pdf, { mergePages: false })
    text = (pages as string[]).join('\n')
  } else if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth')
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buffer) })
    text = value
  } else if (TEXT_TYPES.some((ext) => name.endsWith(ext))) {
    text = new TextDecoder().decode(buffer)
  } else {
    throw new InputError('Unsupported file type. Use PDF, DOCX, TXT or MD.')
  }
  return cleanText(text)
}

export function cleanText(text: string): string {
  const cleaned = text.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!cleaned) throw new InputError('No readable text found. Scanned PDFs are not supported yet.')
  if (cleaned.length > MAX_TEXT_CHARS) throw new InputError('Text is too long (max 30,000 characters).')
  return cleaned
}
