import { defineDoctype } from "@ddcore/sdk";
import { userField, ownedPermissions } from "../../lib/meta";

// What the person tells about themselves, for whoever builds the plan (Claude through the MCP) and for
// the BMI. One per user, typed in the app's Perfil screen.
export default defineDoctype({
  name: "Trainee Profile",
  module: "Workout",
  label: "Trainee Profile",
  fields: [
    { ...userField, unique: true },
    { fieldname: "birth_date", fieldtype: "Date", label: "Birth Date" },
    { fieldname: "sex", fieldtype: "Select", label: "Sex", options: ["", "male", "female"] },
    { fieldname: "height_cm", fieldtype: "Float", label: "Height (cm)", min: 100, max: 250 },
    {
      fieldname: "fitness_level", fieldtype: "Select", label: "Fitness Level",
      options: ["", "sedentary", "beginner", "intermediate", "advanced"],
    },
    { fieldname: "daily_routine", fieldtype: "Select", label: "Daily Routine", options: ["", "seated", "on_feet", "physical"] },
    { fieldname: "training_days", fieldtype: "Int", label: "Training Days per Week", min: 1, max: 7 },
    { fieldname: "notes", fieldtype: "Small Text", label: "Notes", description: "Injuries, limits, goal" },
  ],
  permissions: ownedPermissions,
} as any);
