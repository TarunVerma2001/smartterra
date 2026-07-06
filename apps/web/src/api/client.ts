import type { MapState } from '@smartterra/gis';

export interface ToolCallRecord {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface AgentResponse {
  reply: string;
  toolCalls: ToolCallRecord[];
  mapState: MapState;
}

export async function sendAgentMessage(
  sessionId: string,
  message: string,
  mapState: MapState,
): Promise<AgentResponse> {
  const res = await fetch('/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, message, mapState }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Agent request failed (${res.status})`);
  }
  return res.json();
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch('/health');
    return res.ok;
  } catch {
    return false;
  }
}
