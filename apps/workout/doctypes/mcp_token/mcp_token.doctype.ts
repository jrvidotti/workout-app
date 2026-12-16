import { defineDoctype } from "@ddcore/sdk";
import { userField } from "../../lib/meta";

// A token that lets Claude reach one person's data through the MCP. Only its sha-256 is kept.
export default defineDoctype({
  name: "MCP Token",
  module: "Workout",
  label: "MCP Token",
  allowCreate: false,
  fields: [
    userField,
    { fieldname: "token_hash", fieldtype: "Data", label: "Token Hash", unique: true, readOnly: true, hidden: true },
    { fieldname: "label", fieldtype: "Data", label: "Label", inListView: true },
    { fieldname: "last_used_at", fieldtype: "Datetime", label: "Last Used At", inListView: true },
    { fieldname: "revoked", fieldtype: "Check", label: "Revoked", inListView: true },
  ],
  // Tokens are managed through workout.services.tokens; the desk only lists and revokes.
  permissions: [{ role: "System Manager", read: true, write: true, delete: true, report: true }],
} as any);
