// What the service worker (src/service-worker.ts) does with each request. It exists only so the app opens
// without signal at the gym: the app's own files are kept on the phone and any screen of the app opens
// from the saved page. Data never goes through it: the API, the sign-in and other sites always go to the
// network, and the app keeps its data in localStorage (lib/store.ts, lib/queue.ts).

export type Route = 'cache' | 'shell' | 'network';

export function route(
	req: { url: string; mode: RequestMode; method: string },
	origin: string,
	base: string,
	assets: Set<string>
): Route {
	if (req.method !== 'GET') return 'network';
	const url = new URL(req.url);
	if (url.origin !== origin) return 'network';
	if (assets.has(url.pathname)) return 'cache';
	if (req.mode === 'navigate' && (url.pathname === base || url.pathname.startsWith(`${base}/`))) return 'shell';
	return 'network';
}
