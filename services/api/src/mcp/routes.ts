import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import type { SessionVerifier } from "../push/session.js";
import type { RateLimiter } from "../rateLimit.js";
import { buildMcpServer } from "./server.js";

const METADATA = "/.well-known/oauth-protected-resource";

export interface McpOauth {
  /** Accepts only tokens of the configured OAuth client. */
  verify: SessionVerifier;
  /** Supabase Auth, the authorization server. */
  issuer: string;
  /** Public origin of this API. */
  origin: string;
}

/**
 * MCP server for cleaning up (mcp-access): stateless Streamable HTTP. Every request is checked
 * anew: the token's signature and client, and the user's current admin role.
 */
export async function mcpRoutes(app: FastifyInstance, opts: { db: pg.Pool; oauth: McpOauth | null; perIp: RateLimiter }) {
  const { db, oauth } = opts;

  for (const url of [METADATA, `${METADATA}/mcp`]) {
    app.get(url, async (_request, reply) => {
      if (!oauth) return reply.code(404).send({ error: "not_found" });
      return {
        resource: `${oauth.origin}/mcp`,
        authorization_servers: [oauth.issuer],
        scopes_supported: ["email"],
        bearer_methods_supported: ["header"],
        resource_name: "Czyżyk",
      };
    });
  }

  app.post("/mcp", async (request, reply) => {
    if (!opts.perIp.hit(`mcp:${request.ip}`)) return reply.code(429).send({ error: "rate_limited" });
    if (!oauth) return reply.code(503).send({ error: "mcp_not_configured" });

    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? "")?.[1];
    const userId = token ? await oauth.verify(token).catch(() => null) : null;
    if (!userId) {
      return reply
        .code(401)
        .header("www-authenticate", `Bearer resource_metadata="${oauth.origin}${METADATA}/mcp"${token ? ', error="invalid_token"' : ""}`)
        .send({ error: "unauthorized" });
    }
    const { rows } = await db.query("select 1 from public.profiles where id = $1 and role = 'admin'", [userId]);
    if (rows.length === 0) return reply.code(403).send({ error: "forbidden" });

    const server = buildMcpServer(db, userId, (entry) => request.log.info({ mcp: entry }, "mcp tool"));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    reply.raw.on("close", () => void server.close());
    reply.hijack();
    try {
      await server.connect(transport);
      await transport.handleRequest(request.raw, reply.raw, request.body);
    } catch {
      // The error may quote the request, so only the fact is logged.
      request.log.error("mcp request failed");
      if (!reply.raw.headersSent) reply.raw.writeHead(500);
      reply.raw.end();
    }
  });

  // No sessions, so no server-initiated stream to open or close.
  app.route({
    method: ["GET", "DELETE"],
    url: "/mcp",
    handler: async (_request, reply) => reply.code(405).header("allow", "POST").send({ error: "method_not_allowed" }),
  });
}
