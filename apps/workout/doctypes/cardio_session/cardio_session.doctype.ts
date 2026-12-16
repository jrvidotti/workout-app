import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// Cardio done outside the plan (walking, running, cycling, volleyball...), typed in the app or by Claude
// through the MCP. Several per day are fine.
export default defineDoctype({
  name: "Cardio Session",
  module: "Workout",
  label: "Cardio Session",
  sortField: "date",
  sortOrder: "desc",
  fields: [
    userField,
    { fieldname: "client_id", fieldtype: "Data", label: "Client ID", readOnly: true },
    { fieldname: "date", fieldtype: "Date", label: "Date", reqd: true, inListView: true },
    { fieldname: "activity", fieldtype: "Select", label: "Activity", options: ["walk", "run", "bike", "volleyball", "other"], reqd: true, inListView: true },
    { fieldname: "minutes", fieldtype: "Int", label: "Minutes", reqd: true, min: 1, max: 600, inListView: true },
    { fieldname: "effort", fieldtype: "Int", label: "Effort (1-5)", min: 1, max: 5, inListView: true },
    { fieldname: "note", fieldtype: "Small Text", label: "Note" },
  ],
  permissions: ownedPermissions,
} as any);
