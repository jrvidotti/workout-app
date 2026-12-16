import { defineController, _ } from "@ddcore/sdk";
import { mirrorUser } from "../../lib/owned";

export default defineController("Trainee Profile", {
  beforeInsert(doc: any) { mirrorUser(doc); },
  validate(doc: any) {
    mirrorUser(doc);
    const title = { title: _("Trainee Profile") };
    if (doc.birth_date) {
      const today = ddcore.utils.nowdate();
      if (String(doc.birth_date) > ddcore.utils.addDays(today, -365 * 10)) ddcore.throw(_("The birth date must be at least 10 years ago"), title);
      if (String(doc.birth_date) < ddcore.utils.addDays(today, -365 * 110)) ddcore.throw(_("The birth date is too far back"), title);
    }
    if (doc.height_cm != null && (doc.height_cm < 100 || doc.height_cm > 250)) ddcore.throw(_("Height must be between 100 and 250 cm"), title);
    if (doc.training_days != null && (doc.training_days < 1 || doc.training_days > 7)) ddcore.throw(_("Training days must be from 1 to 7"), title);
  },
} as any);
