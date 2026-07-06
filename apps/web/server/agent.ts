import { ChatOpenAI } from '@langchain/openai';
import { BaseMessage, HumanMessage, ToolMessage } from '@langchain/core/messages';
import type { MapState } from '@smartterra/gis';
import { SYSTEM_PROMPT } from './system-prompt.js';
import { buildAgentTools, createMapContext } from './tools.js';

export interface ToolCallRecord {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

const histories = new Map<string, BaseMessage[]>();

function getLlm() {
  const apiKey = process.env.OPENAI_API_KEY;
  return new ChatOpenAI({
    model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
    temperature: 0,
    apiKey,
  });
}

export async function chat(sessionId: string, message: string, mapState: MapState) {
  if (!process.env.OPENAI_API_KEY) {
    return {
      reply: 'OpenAI API key is not configured. Set OPENAI_API_KEY in apps/web/.env',
      toolCalls: [] as ToolCallRecord[],
      mapState,
    };
  }

  const ctx = createMapContext(mapState);
  const tools = buildAgentTools(ctx);
  const llmWithTools = getLlm().bindTools(tools);
  const toolMap = new Map(tools.map((t) => [t.name, t]));

  const history = histories.get(sessionId) ?? [];
  const messages: BaseMessage[] = [...history, new HumanMessage(message)];
  const toolCalls: ToolCallRecord[] = [];
  const maxIterations = 10;

  for (let i = 0; i < maxIterations; i++) {
    const response = await llmWithTools.invoke([
      { role: 'system', content: SYSTEM_PROMPT } as unknown as BaseMessage,
      ...messages,
    ]);

    messages.push(response);

    if (!response.tool_calls?.length) {
      histories.set(sessionId, messages.slice(-20));
      return {
        reply: typeof response.content === 'string' ? response.content : JSON.stringify(response.content),
        toolCalls,
        mapState: ctx.state,
      };
    }

    for (const call of response.tool_calls) {
      const tool = toolMap.get(call.name);
      let resultStr: string;
      try {
        if (!tool) {
          resultStr = JSON.stringify({ success: false, message: `Unknown tool: ${call.name}`, mapState: ctx.state });
        } else {
          resultStr = await tool.invoke(call.args as Record<string, unknown>);
        }
      } catch (err) {
        resultStr = JSON.stringify({
          success: false,
          message: err instanceof Error ? err.message : 'Tool execution failed',
          mapState: ctx.state,
        });
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(resultStr);
      } catch {
        parsed = resultStr;
      }

      toolCalls.push({
        tool: call.name,
        args: call.args as Record<string, unknown>,
        result: parsed,
      });

      messages.push(
        new ToolMessage({
          content: resultStr,
          tool_call_id: call.id ?? call.name,
        }),
      );
    }
  }

  histories.set(sessionId, messages.slice(-20));
  return {
    reply: 'Hit tool limit — partial changes kept.',
    toolCalls,
    mapState: ctx.state,
  };
}
