export const config = {
  port: Number(process.env.PORT ?? 8787),
  /** true = no API key needed: deterministic fake LLM + local embeddings (dev, demo, CI). */
  mockLlm: process.env.MOCK_LLM === 'true',
  chatModel: process.env.OPENAI_CHAT_MODEL ?? 'gpt-6-luna',
  embeddingsModel: process.env.OPENAI_EMBEDDINGS_MODEL ?? 'text-embedding-3-small',
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(','),
  sessionTtlMs: 30 * 60 * 1000,
  llmTimeoutMs: 60_000,
}
