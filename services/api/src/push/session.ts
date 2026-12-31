import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

/** Resolves a Supabase access token to the user id, or throws when it is not valid. */
export type SessionVerifier = (accessToken: string) => Promise<string>;

interface VerifierOptions {
  supabaseUrl: string;
  jwtSecret?: string;
  /** Overrides the project JWKS (tests use a local key set). */
  keys?: JWTVerifyGetKey;
}

export const supabaseIssuer = (supabaseUrl: string) => `${supabaseUrl.replace(/\/+$/, "")}/auth/v1`;

/**
 * Verifies Supabase JWTs: signature (project JWKS, or the legacy HS256 secret), issuer
 * `<SUPABASE_URL>/auth/v1`, audience `authenticated` and expiry.
 */
function createTokenVerifier(options: VerifierOptions) {
  const issuer = supabaseIssuer(options.supabaseUrl);
  const secret = options.jwtSecret ? new TextEncoder().encode(options.jwtSecret) : null;
  const keys = options.keys ?? createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

  return async (accessToken: string): Promise<{ userId: string; clientId: string | null }> => {
    const verifyOptions = { issuer, audience: "authenticated" };
    const { payload } = secret
      ? await jwtVerify(accessToken, secret, { ...verifyOptions, algorithms: ["HS256"] })
      : await jwtVerify(accessToken, keys, { ...verifyOptions, algorithms: ["ES256", "RS256"] });
    if (typeof payload.sub !== "string" || payload.sub === "") throw new Error("token without subject");
    return { userId: payload.sub, clientId: payload.client_id ? String(payload.client_id) : null };
  };
}

/** The PWA's own sessions. Tokens issued to an OAuth client (mcp-access) are refused. */
export function createSessionVerifier(options: VerifierOptions): SessionVerifier {
  const verify = createTokenVerifier(options);
  return async (accessToken) => {
    const { userId, clientId } = await verify(accessToken);
    if (clientId) throw new Error("OAuth client token outside MCP");
    return userId;
  };
}

/** Tokens issued to the one configured OAuth client (mcp-access); PWA sessions are refused. */
export function createClientVerifier(options: VerifierOptions & { clientId: string }): SessionVerifier {
  const verify = createTokenVerifier(options);
  return async (accessToken) => {
    const { userId, clientId } = await verify(accessToken);
    if (clientId !== options.clientId) throw new Error("token of another client");
    return userId;
  };
}
