import { defineController, _ } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export default defineController("Body Measurement", {
  beforeInsert(doc: any) { mirrorUser(doc); },
  validate(doc: any) {
    mirrorUser(doc);
    if (doc.weight_kg == null && doc.waist_cm == null) {
      ddcore.throw(_("Type the weight, the waist or both"), { title: _("Body Measurement") });
    }
    if (doc.weight_kg != null && (doc.weight_kg < 30 || doc.weight_kg > 300)) {
      ddcore.throw(_("Weight must be between 30 and 300 kg"), { title: _("Body Measurement") });
    }
    if (doc.waist_cm != null && (doc.waist_cm < 40 || doc.waist_cm > 200)) {
      ddcore.throw(_("Waist must be between 40 and 200 cm"), { title: _("Body Measurement") });
    }
    if (doc.date && String(doc.date) > ddcore.utils.nowdate()) {
      ddcore.throw(_("The date cannot be in the future"), { title: _("Body Measurement") });
    }
  },
} as any);
