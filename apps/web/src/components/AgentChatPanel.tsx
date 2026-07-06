import { useState } from 'react';
import { sendAgentMessage, type ToolCallRecord } from '../api/client';
import { mapController } from '../map/controller';
import { useMapStore } from '../store/mapStore';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: ToolCallRecord[];
}

export function AgentChatPanel() {
  const { sessionId } = useMapStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    setError(null);
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setLoading(true);
    try {
      const res = await sendAgentMessage(sessionId, text);
      mapController.applyAgentMapState(res.mapState);
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: res.reply, toolCalls: res.toolCalls },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent request failed';
      setError(msg);
      setMessages((m) => [...m, { role: 'assistant', content: `Error: ${msg}` }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <h3 className="mb-2 text-sm font-semibold text-slate-800">Agent</h3>
      <div className="flex-1 space-y-3 overflow-y-auto rounded border border-slate-200 bg-slate-50 p-2">
        {messages.length === 0 && (
          <p className="text-xs text-slate-500">
            Try: &quot;Colour mains by diameter, filter over 400mm, buffer 100m, show hydrants inside&quot;
          </p>
        )}
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`rounded-md p-2 text-sm ${
              msg.role === 'user' ? 'ml-4 bg-slate-800 text-white' : 'mr-4 bg-white text-slate-800'
            }`}
          >
            <div>{msg.content}</div>
            {msg.toolCalls && msg.toolCalls.length > 0 && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer font-medium text-slate-600">
                  Tool calls ({msg.toolCalls.length})
                </summary>
                <div className="mt-1 space-y-2">
                  {msg.toolCalls.map((tc, j) => (
                    <div key={j} className="rounded border border-slate-200 bg-slate-50 p-2">
                      <div className="font-mono font-semibold text-emerald-700">{tc.tool}</div>
                      <pre className="mt-1 overflow-x-auto text-[10px] text-slate-600">
                        {JSON.stringify(tc.args, null, 2)}
                      </pre>
                      <pre className="mt-1 overflow-x-auto text-[10px] text-slate-500">
                        {JSON.stringify(tc.result, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        ))}
        {loading && <div className="text-xs text-slate-500">Agent is thinking…</div>}
        {error && <div className="text-xs text-red-600">{error}</div>}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Ask the map agent…"
          className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-sm"
          disabled={loading}
        />
        <button
          type="button"
          onClick={send}
          disabled={loading}
          className="rounded bg-emerald-700 px-3 py-1.5 text-sm text-white hover:bg-emerald-600 disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}
