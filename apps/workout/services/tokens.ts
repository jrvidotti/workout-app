// The profile screen's "Conectar ao Claude": make, list and revoke MCP tokens.
import { _ } from "@ddcore/sdk";
import { traineeMethod, loadOwned } from "../lib/owned";
import { hashToken } from "../lib/tokens";

const SYSTEM = { ignorePermissions: true } as any;

export const create = traineeMethod((args: any) => {
  const token = ddcore.crypto.randomToken(32);
  const label = String(args.label || "Claude").slice(0, 80);
  const doc = ddcore.newDoc("MCP Token", { user: ddcore.session.user, token_hash: hashToken(token), label } as any).insert(SYSTEM);
  const base = String(ddcore.siteUrl() || "").replace(/\/+$/, "");
  return { id: doc.id, label, token, url: `${base}/api/method/workout.services.mcp.serve/${token}` };
});

export const list = traineeMethod(() =>
  (ddcore.db.getAll("MCP Token", {
    fields: ["id", "label", "creation", "last_used_at", "revoked"], filters: [["user", "=", ddcore.session.user]],
    orderBy: "creation desc",
  } as any) as any[]).map((t) => ({ id: t.id, label: t.label, created: t.creation, last_used_at: t.last_used_at || null, revoked: !!t.revoked })));

export const revoke = traineeMethod((args: any) => {
  const t = loadOwned("MCP Token", args.id);
  if (!t.revoked) ddcore.db.setValue("MCP Token", t.id, "revoked", 1);
  return { ok: true, label: t.label || _("Token") };
});
