import type { Room } from './room';

export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  WEB_URL: string;
  ALLOWED_ORIGINS: string;
  SHARED_SECRET: string;
}
