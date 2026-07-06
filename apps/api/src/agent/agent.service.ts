import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, AIMessage, BaseMessage, ToolMessage } from '@langchain/core/messages';
import { GeoDataService } from '../geo/geo-data.service';
import { SessionStore } from './session.store';
import { SYSTEM_PROMPT } from './system-prompt';
import { buildAgentTools } from './tools';

export interface ToolCallRecord {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

@Injectable()
export class AgentService implements OnModuleInit {
  private readonly logger = new Logger(AgentService.name);
  private llm!: ChatOpenAI;
  private histories = new Map<string, BaseMessage[]>();

  constructor(
    private readonly config: ConfigService,
    private readonly sessionStore: SessionStore,
    private readonly geoData: GeoDataService,
  ) {}

  onModuleInit() {
    const apiKey = this.config.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      this.logger.warn('OPENAI_API_KEY not set — agent will fail until configured.');
    }
    this.llm = new ChatOpenAI({
      model: this.config.get('OPENAI_MODEL') ?? 'gpt-4o-mini',
      temperature: 0,
      apiKey,
    });
  }

  async chat(sessionId: string, message: string) {
    if (!this.config.get('OPENAI_API_KEY')) {
      return {
        reply: 'OpenAI API key is not configured. Set OPENAI_API_KEY in apps/api/.env',
        toolCalls: [] as ToolCallRecord[],
        mapState: this.sessionStore.getOrCreate(sessionId),
      };
    }

    const tools = buildAgentTools(this.sessionStore, this.geoData, sessionId);
    const llmWithTools = this.llm.bindTools(tools);
    const toolMap = new Map(tools.map((t) => [t.name, t]));

    const history = this.histories.get(sessionId) ?? [];
    const messages: BaseMessage[] = [
      ...history,
      new HumanMessage(message),
    ];

    const toolCalls: ToolCallRecord[] = [];
    let iterations = 0;
    const maxIterations = 10;

    while (iterations < maxIterations) {
      iterations++;
      const response = await llmWithTools.invoke([
        { role: 'system', content: SYSTEM_PROMPT } as unknown as BaseMessage,
        ...messages,
      ]);

      messages.push(response);

      if (!response.tool_calls?.length) {
        this.histories.set(sessionId, messages.slice(-20));
        return {
          reply: typeof response.content === 'string' ? response.content : JSON.stringify(response.content),
          toolCalls,
          mapState: this.sessionStore.getOrCreate(sessionId),
        };
      }

      for (const call of response.tool_calls) {
        const tool = toolMap.get(call.name);
        let resultStr: string;
        try {
          if (!tool) {
            resultStr = JSON.stringify({ success: false, message: `Unknown tool: ${call.name}` });
          } else {
            resultStr = await tool.invoke(call.args as Record<string, unknown>);
          }
        } catch (err) {
          resultStr = JSON.stringify({
            success: false,
            message: err instanceof Error ? err.message : 'Tool execution failed',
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

    this.histories.set(sessionId, messages.slice(-20));
    return {
      reply: 'Reached maximum tool iterations. Partial results applied.',
      toolCalls,
      mapState: this.sessionStore.getOrCreate(sessionId),
    };
  }
}
