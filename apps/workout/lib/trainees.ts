// Who may use the app. There is no self sign-up with Google (auth.sso.google has no `provision`):
// a Google sign-in only reaches a User that already exists with that e-mail. DDCORE_APP_TRAINEE_EMAILS
// (comma or space separated) lists them; every migrate makes each one an enabled Website User with the
// Trainee role. Removing an address from the list does not disable the account.

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** Ensures a Website User with the Trainee role for every valid e-mail in `raw`. Returns the e-mails handled. */
export function syncTrainees(raw: string | null | undefined): string[] {
  const emails = String(raw || "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => EMAIL.test(e));
  const done: string[] = [];
  for (const email of Array.from(new Set(emails))) {
    const found = ddcore.db.getAll("User", { fields: ["id"], filters: [["email", "=", email]], limit: 1 } as any) as any[];
    const id = found.length ? found[0].id : ddcore.db.exists("User", email);
    if (!id) {
      ddcore.newDoc("User", {
        email, full_name: email.split("@")[0], user_type: "Website User", enabled: 1, roles: [{ role: "Trainee" }],
      } as any).insert({ ignorePermissions: true } as any);
      done.push(email);
      continue;
    }
    const user = ddcore.getDoc("User", id, { ignorePermissions: true }) as any;
    if (user.user_type !== "Website User") {
      ddcore.log.warn("DDCORE_APP_TRAINEE_EMAILS names a desk user; it was left as it is", { email });
      continue;
    }
    let changed = false;
    if (!user.enabled) { user.enabled = 1; changed = true; }
    if (!(user.roles || []).some((r: any) => r.role === "Trainee")) {
      user.roles = [...(user.roles || []), { role: "Trainee" }];
      changed = true;
    }
    if (changed) user.save({ ignorePermissions: true } as any);
    done.push(email);
  }
  return done;
}
