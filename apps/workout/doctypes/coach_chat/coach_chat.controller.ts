import { defineController } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export default defineController("Coach Chat", {
  beforeInsert(doc: any) { mirrorUser(doc); },
  validate(doc: any) { mirrorUser(doc); },
} as any);
