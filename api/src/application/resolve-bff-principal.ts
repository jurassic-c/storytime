import type { Clock } from "../domain/ports/clock.js";
import type { BffSessionRepository } from "../domain/ports/bff-session-repository.js";
import type { Principal } from "../domain/principal.js";

export type ResolveBffPrincipalDeps = {
  bffSessionRepository: BffSessionRepository;
  clock: Clock;
};

export async function resolveBffPrincipal(
  deps: ResolveBffPrincipalDeps,
  sessionId: string,
): Promise<Principal | null> {
  const session = await deps.bffSessionRepository.findById(sessionId);
  if (!session) {
    return null;
  }
  if (session.expiresAt.getTime() <= deps.clock.now().getTime()) {
    return null;
  }
  return deps.bffSessionRepository.resolvePrincipal(session);
}