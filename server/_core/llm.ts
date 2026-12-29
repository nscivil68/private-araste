type LlmMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export async function listLLMModels(): Promise<{ data: { id: string }[] }> {
  const base = process.env.BUILT_IN_FORGE_API_URL;
  const key = process.env.BUILT_IN_FORGE_API_KEY;
  if (!base || !key) return { data: [] };
  const response = await fetch(`${base.replace(/\/$/, '')}/v1/models`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!response.ok) throw new Error(`مدل داخلی در دسترس نیست (${response.status})`);
  const payload = (await response.json()) as { data?: { id?: string }[] };
  return { data: (payload.data || []).filter((m): m is { id: string } => Boolean(m.id)).map((m) => ({ id: m.id })) };
}

export async function invokeLLM(input: {
  model: string;
  messages: LlmMessage[];
  response_format?: Record<string, unknown>;
  max_completion_tokens?: number;
  reasoning?: { effort: string };
}): Promise<{ choices: { message: { content: string } }[] }> {
  const base = process.env.BUILT_IN_FORGE_API_URL;
  const key = process.env.BUILT_IN_FORGE_API_KEY;
  if (!base || !key) throw new Error('مدل داخلی هنوز در محیط اجرا فعال نشده است.');
  const response = await fetch(`${base.replace(/\/$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = (await response.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!response.ok || payload.error) throw new Error(payload.error?.message || `تحلیل مدل ناموفق بود (${response.status})`);
  return { choices: [{ message: { content: payload.choices?.[0]?.message?.content || '' } }] };
}
