import { defineDoctype } from "@ddcore/sdk";

// One exercise of a Workout. item_key is stable across edits: Session Set rows point at it.
export default defineDoctype({
  name: "Workout Item",
  module: "Workout",
  label: "Workout Item",
  isChild: true,
  fields: [
    { fieldname: "item_key", fieldtype: "Data", label: "Item Key", readOnly: true },
    { fieldname: "exercise_id", fieldtype: "Data", label: "Exercise ID", description: "Free Exercise DB id" },
    { fieldname: "name", fieldtype: "Data", label: "Name", reqd: true, inListView: true },
    { fieldname: "tips", fieldtype: "Small Text", label: "Tips" },
    { fieldname: "images", fieldtype: "JSON", label: "Images" },
    // The Free Exercise DB muscle names (chest, lats, quadriceps...), as it returned them.
    { fieldname: "primary_muscles", fieldtype: "JSON", label: "Primary Muscles" },
    { fieldname: "secondary_muscles", fieldtype: "JSON", label: "Secondary Muscles" },
    { fieldname: "kind", fieldtype: "Select", label: "Kind", options: ["strength", "time"], default: "strength", inListView: true },
    { fieldname: "sets", fieldtype: "Int", label: "Sets", min: 0, inListView: true },
    { fieldname: "reps", fieldtype: "Data", label: "Reps", inListView: true },
    { fieldname: "load_kg", fieldtype: "Float", label: "Load (kg)", min: 0, inListView: true },
    { fieldname: "rest_sec", fieldtype: "Int", label: "Rest (s)", min: 0, default: 90 },
    { fieldname: "minutes", fieldtype: "Int", label: "Minutes", min: 0 },
    { fieldname: "notes", fieldtype: "Small Text", label: "Notes" },
  ],
} as any);
