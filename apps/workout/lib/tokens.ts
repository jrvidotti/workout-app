// MCP tokens: a random secret per person, shown once; only its sha-256 is stored.

export function hashToken(raw: string): string {
  return ddcore.crypto.sha256(String(raw));
}

/** The owner of a live (not revoked) token, or null. Records when it was last used. */
export function userForToken(raw: string): string | null {
  const t = String(raw || "").trim();
  if (t.length < 20) return null;
  const rows = ddcore.db.getAll("MCP Token", {
    fields: ["id", "user", "revoked"], filters: [["token_hash", "=", hashToken(t)]], limit: 1,
  } as any) as any[];
  if (!rows.length || rows[0].revoked) return null;
  ddcore.db.setValue("MCP Token", rows[0].id, "last_used_at", ddcore.utils.now());
  return rows[0].user;
}
