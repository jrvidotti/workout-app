import { defineApp } from "@ddcore/sdk";
import { syncTrainees } from "./lib/trainees";

export default defineApp({
  name: "workout",
  title: "Workout",
  version: "0.1.0",
  // ddcore: the site's range in ddcore.json applies.
  roles: ["Trainee"],
  // The phone app (client/app, a SvelteKit SPA) at /treino: Trainees sign in with Google as Website
  // Users and call the `portal: true` methods of workout.services.*. `root: true`: / redirects there;
  // the administrator reaches the desk at /app.
  www: { "/treino": { dir: "client/app/build", root: true } },
  afterMigrate() {
    // No self sign-up: DDCORE_APP_TRAINEE_EMAILS lists who may sign in (see lib/trainees.ts).
    syncTrainees(ddcore.env("trainee_emails"));
  },
  desk: { include: [], home: "Workout", logo: "🏋️" },
} as any);
