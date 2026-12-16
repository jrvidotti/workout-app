import { defineController } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export default defineController("Plan Change", {
  beforeInsert(doc: any) {
    mirrorUser(doc);
    doc.at = doc.at || ddcore.utils.now();
    doc.source = doc.source || "Claude";
  },
  validate: mirrorUser,
} as any);
