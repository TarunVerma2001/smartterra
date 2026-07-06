import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronDown, Loader2, Send } from 'lucide-react';
import { sendAgentMessage, type ToolCallRecord } from '../api/client';
import { useMapStore } from '../store/mapStore';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: ToolCallRecord[];
}

const SUGGESTIONS = [
  'What layers are available?',
  'Colour mains by diameter and filter over 200mm',
];

function getToolResultMessage(result: unknown): string | null {
  if (result && typeof result === 'object' && 'message' in result) {
    const message = (result as { message: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return null;
}

function ToolCallDetails({ toolCalls }: { toolCalls: ToolCallRecord[] }) {
  return (
    <div className="mt-2 space-y-1.5">
      <Separator className="my-2" />
      <p className="text-xs font-medium text-muted-foreground">
        {toolCalls.length} tool call{toolCalls.length === 1 ? '' : 's'}
      </p>
      {toolCalls.map((tc, j) => {
        const summary = getToolResultMessage(tc.result);
        return (
          <Collapsible key={j} defaultOpen={false}>
            <CollapsibleTrigger className="group flex w-full items-center gap-2 rounded-md border bg-background/60 px-2 py-1.5 text-left text-xs hover:bg-background">
              <Badge variant="secondary" className="font-mono text-[10px]">
                {tc.tool}
              </Badge>
              {summary && (
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {summary}
                </span>
              )}
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-1 space-y-1 rounded-md border bg-background/40 p-2">
              <pre className="overflow-x-auto text-[10px] leading-relaxed text-muted-foreground">
                {JSON.stringify(tc.args, null, 2)}
              </pre>
              <pre className="overflow-x-auto text-[10px] leading-relaxed text-muted-foreground">
                {JSON.stringify(tc.result, null, 2)}
              </pre>
            </CollapsibleContent>
          </Collapsible>
        );
      })}
    </div>
  );
}

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';

  return (
    <div className={cn('flex w-full', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm',
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'border bg-muted text-foreground',
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
        ) : (
          <div className="prose prose-sm max-w-none break-words prose-p:my-1 prose-ul:my-1 prose-ol:my-1 prose-li:my-0 prose-headings:my-2 dark:prose-invert">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
          </div>
        )}
        {msg.toolCalls && msg.toolCalls.length > 0 && (
          <ToolCallDetails toolCalls={msg.toolCalls} />
        )}
      </div>
    </div>
  );
}

export function AgentChatPanel() {
  const { sessionId, mapState, setMapState } = useMapStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    setError(null);
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setLoading(true);
    try {
      const res = await sendAgentMessage(sessionId, text, mapState);
      setMapState(res.mapState);
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: res.reply, toolCalls: res.toolCalls },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent request failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScrollArea className="min-h-0 flex-1 px-3 pt-3">
        <div className="space-y-3 pb-3">
          {messages.length === 0 && !loading && (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm text-muted-foreground">
                Ask the agent to explore the Vancouver water network map.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <Badge
                    key={s}
                    variant="outline"
                    className="cursor-pointer px-2 py-1 text-xs font-normal hover:bg-muted"
                    onClick={() => setInput(s)}
                  >
                    {s}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <MessageBubble key={i} msg={msg} />
          ))}

          {loading && (
            <div className="flex w-full justify-start">
              <div className="max-w-[85%] space-y-2 rounded-2xl border bg-muted px-3 py-2">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" />
                  Thinking…
                </div>
                <Skeleton className="h-3 w-48" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {error && (
        <div className="px-3 pb-2">
          <Alert variant="destructive">
            <AlertTitle>Request failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      )}

      <div className="shrink-0 border-t bg-background p-3">
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Ask the map agent…"
            disabled={loading}
            rows={2}
            className="min-h-[60px] resize-none"
          />
          <Button
            type="button"
            onClick={() => void send()}
            disabled={loading || !input.trim()}
            size="icon"
            className="shrink-0"
          >
            <Send className="size-4" />
            <span className="sr-only">Send</span>
          </Button>
        </div>
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          Enter to send · Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}
