// What the app keeps on the phone: the last overview (so the home screen opens offline) and the session
// in progress (so a marked set survives a reload before it reaches the server).
import { readJSON, writeJSON } from './local.ts';
import type { LocalSession } from './session.ts';
import type { Overview } from './types.ts';

const OVERVIEW = 'workout.overview';
const SESSION = 'workout.session';

export const store = {
	overview: {
		load: (): Overview | null => readJSON<Overview | null>(OVERVIEW, null),
		save: (o: Overview | null) => writeJSON(OVERVIEW, o)
	},
	session: {
		load: (): LocalSession | null => readJSON<LocalSession | null>(SESSION, null),
		save: (s: LocalSession | null) => writeJSON(SESSION, s)
	},
	/** On sign-out: nothing of this person stays on the phone. */
	clear() {
		writeJSON(OVERVIEW, null);
		writeJSON(SESSION, null);
		writeJSON('workout.queue', null);
		writeJSON('workout.dropped', null);
		writeJSON('workout.progress', null);
	}
};
