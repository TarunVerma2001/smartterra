const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export interface ToolCallRecord {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface AgentResponse {
  reply: string;
  toolCalls: ToolCallRecord[];
  mapState: import('@smartterra/gis').MapState;
}

export async function sendAgentMessage(
  sessionId: string,
  message: string,
): Promise<AgentResponse> {
  const res = await fetch(`${API_URL}/agent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, message }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Agent request failed (${res.status})`);
  }
  return res.json();
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`);
    return res.ok;
  } catch {
    return false;
  }
}
