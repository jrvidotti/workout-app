import { defineController } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export default defineController("Exercise Note", {
  beforeInsert(doc: any) { mirrorUser(doc); },
  validate(doc: any) { mirrorUser(doc); },
} as any);
