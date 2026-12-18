import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// A workout done (or under way). The sets are a copy of the plan at the start, so a later change
// to the plan does not rewrite what was done.
export default defineDoctype({
  name: "Workout Session",
  module: "Workout",
  label: "Workout Session",
  sortField: "started_at",
  sortOrder: "desc",
  uniqueKeys: [{ name: "user_client", fields: ["user", "client_id"] }],
  fields: [
    userField,
    { fieldname: "workout", fieldtype: "Link", label: "Workout", options: "Workout", inListView: true },
    { fieldname: "workout_code", fieldtype: "Data", label: "Workout Code" },
    { fieldname: "workout_title", fieldtype: "Data", label: "Workout Title" },
    { fieldname: "date", fieldtype: "Date", label: "Date", inListView: true },
    { fieldname: "started_at", fieldtype: "Datetime", label: "Started At" },
    { fieldname: "finished_at", fieldtype: "Datetime", label: "Finished At" },
    { fieldname: "warmup_done_at", fieldtype: "Datetime", label: "Warm-up Done At" },
    { fieldname: "duration_sec", fieldtype: "Int", label: "Duration (s)", min: 0 },
    { fieldname: "status", fieldtype: "Select", label: "Status", options: ["In Progress", "Done", "Abandoned"], default: "In Progress", inListView: true },
    { fieldname: "difficulty", fieldtype: "Int", label: "Difficulty", min: 1, max: 5, inListView: true },
    { fieldname: "note", fieldtype: "Small Text", label: "Note" },
    { fieldname: "client_id", fieldtype: "Data", label: "Client ID", reqd: true },
    { fieldname: "sets", fieldtype: "Table", label: "Sets", options: "Session Set" },
  ],
  permissions: ownedPermissions,
} as any);
