import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// Weight and waist on a date, typed in the app, with optional front and side photos. One per user and date.
export default defineDoctype({
  name: "Body Measurement",
  module: "Workout",
  label: "Body Measurement",
  sortField: "date",
  sortOrder: "desc",
  uniqueKeys: [{ name: "user_date", fields: ["user", "date"] }],
  fields: [
    userField,
    { fieldname: "date", fieldtype: "Date", label: "Date", reqd: true, inListView: true },
    { fieldname: "weight_kg", fieldtype: "Float", label: "Weight (kg)", min: 30, max: 300, inListView: true },
    { fieldname: "waist_cm", fieldtype: "Float", label: "Waist (cm)", min: 40, max: 200, inListView: true },
    { fieldname: "note", fieldtype: "Small Text", label: "Note" },
    // Progress photos, private to their owner; deleting the day deletes them (File attached to the doc).
    { fieldname: "front_photo", fieldtype: "Attach Image", label: "Front Photo", readOnly: true },
    { fieldname: "side_photo", fieldtype: "Attach Image", label: "Side Photo", readOnly: true },
  ],
  permissions: ownedPermissions,
} as any);
