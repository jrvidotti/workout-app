import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// A change Claude made to the plan through the MCP, with the reason. The app shows the unseen ones.
export default defineDoctype({
  name: "Plan Change",
  module: "Workout",
  label: "Plan Change",
  sortField: "at",
  sortOrder: "desc",
  allowCreate: false,
  fields: [
    userField,
    { fieldname: "at", fieldtype: "Datetime", label: "At", inListView: true },
    { fieldname: "source", fieldtype: "Select", label: "Source", options: ["Claude"], default: "Claude" },
    { fieldname: "workout", fieldtype: "Link", label: "Workout", options: "Workout", inListView: true },
    { fieldname: "summary", fieldtype: "Data", label: "Summary", reqd: true, inListView: true },
    { fieldname: "reason", fieldtype: "Small Text", label: "Reason", reqd: true },
    { fieldname: "before", fieldtype: "JSON", label: "Before" },
    { fieldname: "after", fieldtype: "JSON", label: "After" },
    { fieldname: "seen", fieldtype: "Check", label: "Seen" },
  ],
  permissions: ownedPermissions,
} as any);
