import { Body, Controller, Post } from '@nestjs/common';
import { AgentService } from './agent.service';
import { AgentRequestDto } from './dto/agent-request.dto';

@Controller('agent')
export class AgentController {
  constructor(private readonly agentService: AgentService) {}

  @Post()
  async chat(@Body() body: AgentRequestDto) {
    return this.agentService.chat(body.sessionId, body.message);
  }
}
