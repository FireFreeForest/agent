import { MastraJwtAuth } from '@mastra/auth';

/**
 * Issuer used by the Go backend when signing access tokens
 * (`internal/service/auth.go`, `jwt.WithIssuer`). Tokens from another issuer
 * are rejected even when the secret matches.
 */
export const JWT_ISSUER = 'fire-free-forest';

function authDisabled(): boolean {
  return ['1', 'true', 'yes'].includes(String(process.env.MASTRA_AUTH_DISABLED).toLowerCase());
}

/**
 * Builds the Mastra auth provider from the backend's JWT configuration.
 *
 * Fails fast when `MASTRA_JWT_SECRET` is missing so a deployment cannot start
 * without authentication. For local Studio work without a backend token, set
 * `MASTRA_AUTH_DISABLED=true` explicitly.
 */
export function createServerAuth(): MastraJwtAuth | undefined {
  if (authDisabled()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('MASTRA_AUTH_DISABLED is not allowed in production');
    }
    console.warn(
      '[auth] MASTRA_AUTH_DISABLED is set; the Mastra API is unauthenticated. Use a backend JWT instead.',
    );
    return undefined;
  }

  const secret = process.env.MASTRA_JWT_SECRET?.trim();
  if (!secret) {
    throw new Error(
      'MASTRA_JWT_SECRET is required and must match the backend JWT_SECRET. ' +
        'Set MASTRA_AUTH_DISABLED=true only for local Studio development without a backend token.',
    );
  }

  return new MastraJwtAuth({
    secret,
    issuer: process.env.MASTRA_JWT_ISSUER?.trim() || JWT_ISSUER,
    mapUserToResourceId: (user) => {
      const id = user.id ?? user.sub;
      if (typeof id !== 'string' || id.trim() === '') {
        throw new Error('Authenticated JWT has no sub/id claim; cannot derive a memory resourceId');
      }
      return id;
    },
  });
}
