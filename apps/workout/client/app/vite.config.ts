import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// `vite dev` at http://localhost:5186/treino/: API calls go to `ddcore dev` through this origin, so the
// `sid` cookie lives on localhost:5186. The port is ddcore's: DDCORE_PORT, else PORT (environment or the
// repository's .env), else 8097.
const env = loadEnv('', '../../../..', ['DDCORE_PORT', 'PORT']);
const ddcore = `http://localhost:${env.DDCORE_PORT || env.PORT || 8097}`;

export default defineConfig({
	server: {
		port: 5186,
		proxy: { '/api': ddcore, '/files': ddcore }
	},
	test: { include: ['src/**/*.test.ts'], environment: 'node' },
	plugins: [tailwindcss(), sveltekit()]
});
