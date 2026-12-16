import { defineController } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export default defineController("Workout Session", {
  beforeInsert(doc: any) { mirrorUser(doc); },
  validate(doc: any) {
    mirrorUser(doc);
    for (const row of doc.sets || []) {
      row.kind = row.kind || "strength";
      row.done = row.done ? 1 : 0;
    }
  },
} as any);
