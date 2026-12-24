import type {
  IssuedTokens,
  OAuthTokenService,
} from "../../../domain/ports/oauth-token-service.js";

export class InMemoryOAuthTokenService implements OAuthTokenService {
  private revoked = new Set<string>();

  async issueTokens(accountId: string, _clientId: string): Promise<IssuedTokens> {
    void accountId;
    return { refreshTokenId: crypto.randomUUID() };
  }

  async revokeRefreshToken(refreshTokenId: string): Promise<void> {
    this.revoked.add(refreshTokenId);
  }

  /** Test helper — not part of the production port contract. */
  async isRefreshTokenRevoked(refreshTokenId: string): Promise<boolean> {
    return this.revoked.has(refreshTokenId);
  }
}