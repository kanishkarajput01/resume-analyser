import type * as z from 'zod'
import type { Embeddings } from '@langchain/core/embeddings'
import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai'
import { config } from '../config.js'
import { mockStructured, HashEmbeddings } from './mock.js'

export type LlmTask = 'analyzeSection' | 'summarize' | 'gradeRelevance' | 'rewriteQuery' | 'answer'

export type LlmRequest = {
  system: string
  user: string
  /** Raw inputs, used only by the mock model to produce realistic output. */
  ctx: Record<string, unknown>
}

export interface Llm {
  structured<S extends z.ZodType>(task: LlmTask, schema: S, req: LlmRequest): Promise<z.infer<S>>
}

let chat: ChatOpenAI | undefined

const openAiLlm: Llm = {
  async structured(task, schema, { system, user }) {
    chat ??= new ChatOpenAI({ model: config.chatModel, timeout: config.llmTimeoutMs, maxRetries: 2 })
    const runnable = chat
      .withStructuredOutput(schema as z.ZodType<Record<string, unknown>>, { name: task })
      .withRetry({ stopAfterAttempt: 2 })
    return (await runnable.invoke([
      { role: 'system', content: system },
      { role: 'user', content: user },
    ])) as z.infer<typeof schema>
  },
}

const mockLlm: Llm = {
  async structured(task, schema, req) {
    return schema.parse(mockStructured(task, req.ctx)) as z.infer<typeof schema>
  },
}

export const getLlm = (): Llm => (config.mockLlm ? mockLlm : openAiLlm)

let embeddings: Embeddings | undefined

export function getEmbeddings(): Embeddings {
  embeddings ??= config.mockLlm ? new HashEmbeddings() : new OpenAIEmbeddings({ model: config.embeddingsModel })
  return embeddings
}
