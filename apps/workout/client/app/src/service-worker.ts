/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Opens the app without signal (spec 6.5): keeps the app's files and its page on the phone. See lib/sw.ts
// for what goes to the network (always the API and the sign-in).
import { base, build, files, version } from '$service-worker';
import { route } from '$lib/sw';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `treino-${version}`;
const SHELL = `${base}/`;
const ASSETS = new Set([...build, ...files]);

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((c) => c.addAll([...ASSETS, SHELL]))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const kind = route(event.request, sw.location.origin, base, ASSETS);
	if (kind === 'network') return;
	if (kind === 'cache') {
		event.respondWith(caches.match(event.request).then((hit) => hit ?? fetch(event.request)));
		return;
	}
	// A screen of the app: the newest page when there is signal, the saved one when there is not. The page
	// is always checked with the server (no-cache): a page the browser kept from an older version points to
	// files that are gone, and the server answers those with the page itself, which leaves a blank screen.
	event.respondWith(
		fetch(event.request.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }).catch(
			async () => (await caches.match(SHELL)) ?? Response.error()
		)
	);
});
