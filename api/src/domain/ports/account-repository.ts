export type Account = {
  id: string;
  issuer: string;
  subject: string;
  email: string;
  displayName: string | null;
  createdAt: Date;
};

export type CreateAccountInput = {
  issuer: string;
  subject: string;
  email: string;
  displayName: string | null;
};

export interface AccountRepository {
  existsByEmail(email: string): Promise<boolean>;
  create(input: CreateAccountInput): Promise<Account>;
  findById(id: string): Promise<Account | null>;
  findByEmail(email: string): Promise<Account | null>;
}