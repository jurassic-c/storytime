export type IssuedTokens = {
  refreshTokenId: string;
};

export interface OAuthTokenService {
  issueTokens(accountId: string, clientId: string): Promise<IssuedTokens>;
  revokeRefreshToken(refreshTokenId: string): Promise<void>;
}