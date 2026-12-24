import type {
  BffSession,
  BffSessionRepository,
  CreateBffSessionInput,
} from "../../../domain/ports/bff-session-repository.js";
import type { AccountRepository } from "../../../domain/ports/account-repository.js";
import type { Principal } from "../../../domain/principal.js";

export class InMemoryBffSessionRepository implements BffSessionRepository {
  private sessions = new Map<string, BffSession>();
  private principals = new Map<string, Principal>();

  constructor(private readonly accountRepository?: AccountRepository) {}

  async findById(sessionId: string): Promise<BffSession | null> {
    return this.sessions.get(sessionId) ?? null;
  }

  async resolvePrincipal(session: BffSession): Promise<Principal | null> {
    if (this.accountRepository) {
      const account = await this.accountRepository.findById(session.accountId);
      if (!account) {
        return null;
      }
      return {
        accountId: account.id,
        email: account.email,
        displayName: account.displayName,
      };
    }
    return this.principals.get(session.accountId) ?? null;
  }

  async create(input: CreateBffSessionInput): Promise<BffSession> {
    const session: BffSession = {
      id: crypto.randomUUID(),
      accountId: input.accountId,
      expiresAt: input.expiresAt,
      refreshTokenId: input.refreshTokenId,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async deleteById(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
  }

  /** Test-only helpers — not used in production paths for Phase 02. */
  seedSession(session: BffSession, principal: Principal): void {
    this.sessions.set(session.id, session);
    this.principals.set(session.accountId, principal);
  }
}