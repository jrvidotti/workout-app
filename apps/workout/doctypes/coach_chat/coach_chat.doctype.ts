import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// The person's conversation with the in-app assistant (lib/coach.ts): the Messages API history as it
// went to and came from Claude, and a change to the plan waiting for the person's Confirmar. One per user.
export default defineDoctype({
  name: "Coach Chat",
  module: "Workout",
  label: "Coach Chat",
  fields: [
    { ...userField, unique: true },
    { fieldname: "status", fieldtype: "Select", label: "Status", options: ["Idle", "Working", "Waiting", "Failed"], default: "Idle", inListView: true },
    { fieldname: "messages", fieldtype: "JSON", label: "Messages" },
    { fieldname: "pending", fieldtype: "JSON", label: "Pending Change" },
    { fieldname: "error", fieldtype: "Small Text", label: "Error" },
    { fieldname: "turn_started", fieldtype: "Datetime", label: "Turn Started" },
    { fieldname: "input_tokens", fieldtype: "Int", label: "Input Tokens", default: 0 },
    { fieldname: "output_tokens", fieldtype: "Int", label: "Output Tokens", default: 0 },
  ],
  permissions: ownedPermissions,
} as any);
