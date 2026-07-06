import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AgentModule } from './agent/agent.module';
import { GeoModule } from './geo/geo.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    GeoModule,
    AgentModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
