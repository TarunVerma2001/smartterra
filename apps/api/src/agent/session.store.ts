import { Injectable } from '@nestjs/common';
import type { MapState } from '@smartterra/gis';
import { GeoDataService } from '../geo/geo-data.service';

@Injectable()
export class SessionStore {
  private sessions = new Map<string, MapState>();

  constructor(private readonly geoData: GeoDataService) {}

  getOrCreate(sessionId: string): MapState {
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, this.geoData.createSessionState());
    }
    return this.sessions.get(sessionId)!;
  }

  get(sessionId: string): MapState | undefined {
    return this.sessions.get(sessionId);
  }

  update(sessionId: string, state: MapState): void {
    this.sessions.set(sessionId, state);
  }

  cloneState(state: MapState): MapState {
    return JSON.parse(JSON.stringify(state)) as MapState;
  }
}
