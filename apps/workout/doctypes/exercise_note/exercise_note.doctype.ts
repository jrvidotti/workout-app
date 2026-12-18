import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// What the person wrote about one exercise (a machine setting, a pain, "go up 2 kg"), typed in the
// exercise screen. One per person and exercise, whatever workout holds it; Claude reads it through the MCP.
export default defineDoctype({
  name: "Exercise Note",
  module: "Workout",
  label: "Exercise Note",
  sortField: "modified",
  sortOrder: "desc",
  fields: [
    userField,
    // The Free Exercise DB id, or "name:" and the name in lower case for an exercise without one (lib/notes.ts).
    { fieldname: "exercise_key", fieldtype: "Data", label: "Exercise Key", readOnly: true, reqd: true },
    { fieldname: "exercise_id", fieldtype: "Data", label: "Exercise ID" },
    { fieldname: "exercise_name", fieldtype: "Data", label: "Exercise", inListView: true },
    { fieldname: "note", fieldtype: "Small Text", label: "Note", reqd: true, inListView: true },
  ],
  permissions: ownedPermissions,
} as any);
