import { defineWorkspace } from "@ddcore/sdk";

// The desk's home for the administrator (desk.home in ddcore.app.ts names it): everything the phone
// app and the Claude connector write, to look up, fix or remove by hand.
export default defineWorkspace({
  name: "Workout",
  label: "Workout",
  icon: "dumbbell",
  roles: ["System Manager"],
  sidebar: [
    { label: "Overview", route: "/app/workspace/Workout", icon: "layout-dashboard" },
    { label: "Workouts", doctype: "Workout", icon: "dumbbell" },
    { label: "Workout Sessions", doctype: "Workout Session", icon: "timer" },
    { label: "Cardio Sessions", doctype: "Cardio Session", icon: "activity" },
    { label: "Body Measurements", doctype: "Body Measurement", icon: "scale" },
    { label: "Trainee Profiles", doctype: "Trainee Profile", icon: "user" },
    { label: "Exercise Notes", doctype: "Exercise Note", icon: "notepad-text" },
    { label: "Plan Changes", doctype: "Plan Change", icon: "history" },
    { label: "Coach Chats", doctype: "Coach Chat", icon: "message-square" },
    { label: "MCP Tokens", doctype: "MCP Token", icon: "key-round" },
  ],
  shortcuts: [
    { label: "Workouts", doctype: "Workout", icon: "dumbbell" },
    { label: "Workout Sessions", doctype: "Workout Session", icon: "timer" },
    { label: "Body Measurements", doctype: "Body Measurement", icon: "scale" },
    { label: "Plan Changes", doctype: "Plan Change", icon: "history" },
  ],
  numberCards: [
    { name: "active_workouts", label: "Active Workouts", doctype: "Workout", filters: { active: 1 }, color: "blue", route: "/app/Workout?active=1" },
    { name: "done_sessions", label: "Sessions Done", doctype: "Workout Session", filters: { status: "Done" }, color: "green", route: "/app/Workout Session?status=Done" },
    { name: "open_sessions", label: "Sessions In Progress", doctype: "Workout Session", filters: { status: "In Progress" }, color: "orange", route: "/app/Workout Session?status=In Progress" },
    { name: "cardio_sessions", label: "Cardio Sessions", doctype: "Cardio Session", color: "purple", route: "/app/Cardio Session" },
  ],
  links: [
    { label: "Plan", items: [{ label: "Workouts", doctype: "Workout" }, { label: "Plan Changes", doctype: "Plan Change" }] },
    {
      label: "Training",
      items: [
        { label: "Workout Sessions", doctype: "Workout Session" },
        { label: "Cardio Sessions", doctype: "Cardio Session" },
        { label: "Body Measurements", doctype: "Body Measurement" },
        { label: "Exercise Notes", doctype: "Exercise Note" },
      ],
    },
    {
      label: "Setup",
      items: [
        { label: "Trainee Profiles", doctype: "Trainee Profile" },
        { label: "Coach Chats", doctype: "Coach Chat" },
        { label: "MCP Tokens", doctype: "MCP Token" },
      ],
    },
  ],
} as any);
