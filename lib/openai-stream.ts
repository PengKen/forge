type Message = { role: "system" | "user" | "assistant"; content: string };

type StreamOptions = {
  model?: string;
  temperature?: number;
  signal: AbortSignal;
  onToken: (token: string) => void;
  onReasoning?: (token: string) => void;
};

const endpoint = () => {
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  return base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
};

export async function streamChat(
  messages: Message[],
  { model, temperature = 0.6, signal, onToken, onReasoning }: StreamOptions,
) {
  const response = await fetch(endpoint(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: model || process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages,
      temperature,
      stream: true,
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    const detail = await response.text();
    throw new Error(`上游接口错误 (${response.status})：${detail.slice(0, 300)}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let output = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const chunk = JSON.parse(data);
        const delta = chunk.choices?.[0]?.delta;
        const reasoning = delta?.reasoning_content ?? delta?.reasoning;
        if (typeof reasoning === "string" && reasoning) onReasoning?.(reasoning);
        const token = delta?.content;
        if (typeof token === "string" && token) {
          output += token;
          onToken(token);
        }
      } catch {
        // Ignore provider keep-alives or malformed non-content chunks.
      }
    }
  }

  return output;
}
