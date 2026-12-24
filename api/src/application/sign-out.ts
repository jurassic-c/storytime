import type { BffSessionRepository } from "../domain/ports/bff-session-repository.js";
import type { OAuthTokenService } from "../domain/ports/oauth-token-service.js";

export type SignOutInput = {
  sessionId: string | null;
};

export type SignOutDeps = {
  bffSessionRepository: BffSessionRepository;
  oauthTokenService: OAuthTokenService;
};

export async function signOut(deps: SignOutDeps, input: SignOutInput): Promise<void> {
  if (!input.sessionId) {
    return;
  }

  const session = await deps.bffSessionRepository.findById(input.sessionId);
  if (!session) {
    return;
  }

  if (session.refreshTokenId) {
    await deps.oauthTokenService.revokeRefreshToken(session.refreshTokenId);
  }

  await deps.bffSessionRepository.deleteById(session.id);
}