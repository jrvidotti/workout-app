// Rules shared by the DocTypes owned by one user (the Trainee who trains).
import { _, whitelisted } from "@ddcore/sdk";

const isManager = (user: string) => ddcore.getRoles(user).includes("System Manager");

/** Fills `user` (owner, else the session user). Only a System Manager may keep a `user` other than their own. */
export function mirrorUser(doc: any) {
  const me = ddcore.session.user;
  doc.user = doc.user || doc.owner || me;
  if (doc.user !== me && !isManager(me)) {
    ddcore.throw(_("You can only write your own records"), { title: _("User") });
  }
}

/** Loads a document and refuses anyone but its `user` (or a System Manager). Services read and write
 *  with `ignorePermissions`, so this check is what keeps one Trainee out of another's data. */
export function loadOwned(doctype: string, id: string): any {
  if (!id) ddcore.throw(_("{0} is required", [_(doctype)]));
  const exists = ddcore.db.exists(doctype, id);
  if (!exists) ddcore.throw(_("{0} not found", [_(doctype)]), { type: "DoesNotExistError" });
  const doc = ddcore.getDoc(doctype, id, { ignorePermissions: true }) as any;
  const me = ddcore.session.user;
  if (doc.user !== me && !isManager(me)) {
    ddcore.throw(_("This is not yours"), { type: "PermissionError" });
  }
  return doc;
}

/** Refuses a caller who is neither a Trainee nor a System Manager. Website Users reach a method only
 *  when it is `portal: true`; the role keeps every other Website User out. */
export function requireTrainee(): void {
  const roles = ddcore.getRoles(ddcore.session.user);
  if (!roles.includes("Trainee") && !roles.includes("System Manager")) {
    ddcore.throw(_("This is only for trainees"), { type: "PermissionError" });
  }
}

/** A POST method the phone app calls: open to Website Users (`portal: true`) and guarded by `requireTrainee`. */
export function traineeMethod(fn: (args: any, ctx?: any) => any) {
  return whitelisted((args: any, ctx: any) => {
    requireTrainee();
    return fn(args || {}, ctx);
  }, { methods: ["POST"], portal: true } as any);
}
