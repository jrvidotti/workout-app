import { defineDoctype } from "@ddcore/sdk";

// One planned set of a session and what was done. (item_key, set_no) identifies it.
export default defineDoctype({
  name: "Session Set",
  module: "Workout",
  label: "Session Set",
  isChild: true,
  fields: [
    { fieldname: "item_key", fieldtype: "Data", label: "Item Key", reqd: true },
    { fieldname: "exercise_id", fieldtype: "Data", label: "Exercise ID" },
    { fieldname: "name", fieldtype: "Data", label: "Name", inListView: true },
    { fieldname: "kind", fieldtype: "Select", label: "Kind", options: ["strength", "time"], default: "strength" },
    { fieldname: "set_no", fieldtype: "Int", label: "Set", min: 1, inListView: true },
    { fieldname: "planned_reps", fieldtype: "Data", label: "Planned Reps" },
    { fieldname: "planned_load_kg", fieldtype: "Float", label: "Planned Load (kg)" },
    { fieldname: "reps_done", fieldtype: "Int", label: "Reps Done", min: 0, inListView: true },
    { fieldname: "load_kg_done", fieldtype: "Float", label: "Load Done (kg)", min: 0, inListView: true },
    { fieldname: "minutes_done", fieldtype: "Int", label: "Minutes Done", min: 0 },
    { fieldname: "done", fieldtype: "Check", label: "Done", inListView: true },
    { fieldname: "done_at", fieldtype: "Datetime", label: "Done At" },
  ],
} as any);
