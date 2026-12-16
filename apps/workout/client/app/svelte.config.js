import adapter from '@sveltejs/adapter-static';

// The phone app is static: ddcore serves it at /treino (`www` in apps/workout/ddcore.app.ts), on the same
// origin and with the `sid` session cookie. The index.html fallback opens any client route
// (/treino/exercicio/2…); bundles go under /treino/_app/…, because /_app belongs to the desk.
/** @type {import('@sveltejs/kit').Config} */
export default {
	kit: {
		adapter: adapter({ pages: 'build', assets: 'build', fallback: 'index.html', strict: true }),
		paths: { base: '/treino' },
		version: { pollInterval: 300_000 }
	},
	compilerOptions: {
		runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
	}
};
