import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// One workout of the rotation (A, B, C…). Claude writes it through the MCP; the app only reads it.
export default defineDoctype({
  name: "Workout",
  module: "Workout",
  label: "Workout",
  titleField: "title",
  sortField: "sequence",
  sortOrder: "asc",
  uniqueKeys: [{ name: "user_code", fields: ["user", "code"] }],
  fields: [
    userField,
    { fieldname: "code", fieldtype: "Data", label: "Code", reqd: true, inListView: true },
    { fieldname: "title", fieldtype: "Data", label: "Title", reqd: true, inListView: true },
    { fieldname: "sequence", fieldtype: "Int", label: "Sequence", default: 1, inListView: true },
    { fieldname: "active", fieldtype: "Check", label: "Active", default: 1, inListView: true },
    { fieldname: "notes", fieldtype: "Small Text", label: "Notes" },
    // Done in one go before the exercises: [{ name, amount, tips, exercise_id, images }].
    { fieldname: "warmup", fieldtype: "JSON", label: "Warm-up" },
    { fieldname: "items", fieldtype: "Table", label: "Items", options: "Workout Item" },
  ],
  permissions: ownedPermissions,
} as any);
