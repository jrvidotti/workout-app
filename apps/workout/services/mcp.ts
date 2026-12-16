// The app's MCP server (lib/mcp.ts) over HTTP, for a Claude connector:
//   POST /api/method/workout.services.mcp.serve/<token>
// The token is the person's (services/tokens.ts), carried in the path because a claude.ai custom
// connector can only authenticate with OAuth or not at all; the access log stops at the method's name.
// An unknown or revoked token answers 404. Everything runs as the token's owner.
import { whitelisted } from "@ddcore/sdk";
import { handleMcp, mcpLimits } from "../lib/mcp";
import { userForToken, hashToken } from "../lib/tokens";

export const serve = whitelisted((args: any, ctx: any) => {
  const token = String(ctx?.request?.pathTail ?? "");
  const owner = userForToken(token);
  if (!owner) ddcore.throw("Not found", { type: "DoesNotExistError" });
  // A speed bump for a leaked token (per process); revoking the token is the real protection.
  const key = "mcp:calls:" + hashToken(token).slice(0, 16);
  const n = (Number(ddcore.cache.get(key)) || 0) + 1;
  if (n > mcpLimits.perMinute) ddcore.throw("Too many requests, try again in a minute", { type: "TooManyRequestsError", retryAfter: 60 } as any);
  ddcore.cache.set(key, n, 60);
  return ddcore.runAs(owner as string, () => handleMcp(String(ctx.request.rawBody ?? ""), owner as string));
}, { allowGuest: true, methods: ["POST"], raw: { contentType: "application/json" }, pathTail: true } as any);
