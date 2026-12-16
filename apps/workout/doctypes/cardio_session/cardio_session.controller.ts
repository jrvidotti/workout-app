import { defineController, _ } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export const CARDIO_ACTIVITIES = ["walk", "run", "bike", "volleyball", "other"];

export default defineController("Cardio Session", {
  beforeInsert(doc: any) { mirrorUser(doc); },
  validate(doc: any) {
    mirrorUser(doc);
    if (!CARDIO_ACTIVITIES.includes(doc.activity)) {
      ddcore.throw(_("Choose the activity"), { title: _("Cardio Session") });
    }
    if (!(Number(doc.minutes) >= 1 && Number(doc.minutes) <= 600)) {
      ddcore.throw(_("Minutes must be between 1 and 600"), { title: _("Cardio Session") });
    }
    if (doc.effort != null && !(doc.effort >= 1 && doc.effort <= 5)) {
      ddcore.throw(_("Effort must be between 1 and 5"), { title: _("Cardio Session") });
    }
    if (doc.date && String(doc.date) > ddcore.utils.nowdate()) {
      ddcore.throw(_("The date cannot be in the future"), { title: _("Cardio Session") });
    }
  },
} as any);
