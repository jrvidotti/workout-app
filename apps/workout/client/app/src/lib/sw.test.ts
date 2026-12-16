import { describe, expect, it } from 'vitest';
import { route } from './sw.ts';

const assets = new Set(['/treino/_app/immutable/entry/start.js', '/treino/icon.svg']);
const at = (path: string, mode: RequestMode = 'no-cors', method = 'GET') =>
	route({ url: `https://treino.example${path}`, mode, method }, 'https://treino.example', '/treino', assets);

describe('what the service worker does with a request', () => {
	it("serves the app's own files from the phone", () => {
		expect(at('/treino/_app/immutable/entry/start.js')).toBe('cache');
		expect(at('/treino/icon.svg')).toBe('cache');
	});

	it('opens any screen of the app without signal, from the saved page', () => {
		expect(at('/treino/', 'navigate')).toBe('shell');
		expect(at('/treino/sessao', 'navigate')).toBe('shell');
		expect(at('/treino/exercicio/2', 'navigate')).toBe('shell');
	});

	it('never keeps the API, the sign-in or anything outside the app', () => {
		expect(at('/api/method/workout.services.app.overview', 'cors')).toBe('network');
		expect(at('/api/method/workout.services.app.saveSession', 'cors', 'POST')).toBe('network');
		expect(at('/api/auth/oidc/google/start?redirect=%2Ftreino%2Fentrar', 'navigate')).toBe('network');
		expect(at('/app/workout', 'navigate')).toBe('network');
		expect(at('/files/x.png')).toBe('network');
		expect(route({ url: 'https://img.example/a.jpg', mode: 'no-cors', method: 'GET' }, 'https://treino.example', '/treino', assets)).toBe('network');
	});
});
