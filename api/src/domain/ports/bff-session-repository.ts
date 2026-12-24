import type { Principal } from "../principal.js";

export type BffSession = {
  id: string;
  accountId: string;
  expiresAt: Date;
  refreshTokenId: string | null;
};

export type CreateBffSessionInput = {
  accountId: string;
  expiresAt: Date;
  refreshTokenId: string | null;
};

export interface BffSessionRepository {
  findById(sessionId: string): Promise<BffSession | null>;
  resolvePrincipal(session: BffSession): Promise<Principal | null>;
  create(input: CreateBffSessionInput): Promise<BffSession>;
  deleteById(sessionId: string): Promise<void>;
}