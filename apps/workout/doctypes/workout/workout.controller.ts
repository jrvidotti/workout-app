import { defineController, _ } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

function checkItems(doc: any) {
  const seen = new Set<string>();
  for (const row of doc.items || []) {
    // defaults of a child row are not applied by the framework
    row.kind = row.kind || "strength";
    if (row.rest_sec == null) row.rest_sec = 90;
    if (!row.item_key || seen.has(row.item_key)) row.item_key = ddcore.utils.randomString(10);
    seen.add(row.item_key);
    if (row.kind === "strength" && !(row.sets > 0)) {
      ddcore.throw(_("Row {0}: a strength exercise needs at least one set", [row.idx]), { title: _("Workout") });
    }
    if (row.kind === "time" && !(row.minutes > 0)) {
      ddcore.throw(_("Row {0}: a timed exercise needs its minutes", [row.idx]), { title: _("Workout") });
    }
    if (row.images != null && !Array.isArray(row.images)) {
      ddcore.throw(_("Row {0}: images must be a list of addresses", [row.idx]), { title: _("Workout") });
    }
  }
}

export default defineController("Workout", {
  beforeInsert(doc: any) { mirrorUser(doc); },
  validate(doc: any) {
    mirrorUser(doc);
    doc.code = String(doc.code || "").trim();
    checkItems(doc);
  },
} as any);
