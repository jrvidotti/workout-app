// The ddcore client, on the same origin (ddcore serves this app at /treino). The trainee is a Website
// User who signs in only with Google; they reach /api/logout and the `portal: true` methods of
// workout.services.app, where every rule lives.
//
// Three errors:
// - `Offline`: no network, timeout, server down (502/503/504) or a reply that is not ddcore's (a gym
//   Wi-Fi captive portal) — worth retrying;
// - `SessionExpired`: 401 or 403 — the app goes to /treino/entrar without clearing local data;
// - `ServerError`: the server refused, with its own (translated) message and `extra.code`.

export class Offline extends Error {
	override name = 'Offline';
	constructor(message = 'Sem conexão') {
		super(message);
	}
}

export class SessionExpired extends Error {
	override name = 'SessionExpired';
	constructor(message = 'Sessão expirada') {
		super(message);
	}
}

export class ServerError extends Error {
	override name = 'ServerError';
	constructor(
		message: string,
		readonly status = 0,
		readonly type = '',
		readonly code = ''
	) {
		super(message);
	}
}

export const BASE = '/treino';
export const LOGIN_PATH = `${BASE}/entrar`;
// The sign-in returns to /treino/entrar: a failure lands there with ?sso_error, a success goes on to /treino/.
export const googleStartUrl = `/api/auth/oidc/google/start?redirect=${encodeURIComponent(LOGIN_PATH)}`;

const TIMEOUT_MS = 30_000;
const TRANSIENT = new Set([502, 503, 504, 511]);
const HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-DDCore-CSRF': '1' };

/** Sends the browser to the sign-in page, once; outside a browser (tests) it does nothing. */
export function goToLogin(): void {
	if (typeof window === 'undefined' || !window.location) return;
	if (window.location.pathname.startsWith(LOGIN_PATH)) return;
	window.location.assign(LOGIN_PATH);
}

async function send(path: string, body: unknown) {
	let res: Response;
	try {
		res = await globalThis.fetch(path, {
			method: 'POST',
			credentials: 'same-origin',
			headers: HEADERS,
			body: JSON.stringify(body ?? {}),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch (e) {
		throw new Offline(e instanceof DOMException && e.name === 'TimeoutError' ? 'Tempo esgotado' : 'Sem conexão');
	}
	let json: any = null;
	try {
		json = await res.json();
	} catch {
		json = null;
	}
	return { res, json };
}

/** `overview` → workout.services.app.overview; `tokens.create` → workout.services.tokens.create. */
export const methodPath = (method: string) =>
	`/api/method/workout.services.${method.includes('.') ? method : `app.${method}`}`;

/** Calls a method without redirecting: the queue decides what a refusal means. */
export async function request<T>(method: string, args?: object): Promise<T> {
	const { res, json } = await send(methodPath(method), args);
	if (res.status === 401 || res.status === 403 || json?.error?.type === 'AuthenticationError') throw new SessionExpired();
	if (TRANSIENT.has(res.status)) throw new Offline(`Servidor indisponível (${res.status})`);
	const isDdcore = json !== null && typeof json === 'object' && (res.ok || typeof json.error?.type === 'string');
	if (!isDdcore) throw new Offline(`Resposta que não é do servidor (${res.status})`);
	if (!res.ok) {
		const e = json.error;
		throw new ServerError(e?.message || `Erro ${res.status} do servidor`, res.status, e?.type ?? '', e?.extra?.code ?? '');
	}
	return (json.data ?? json.message ?? json) as T;
}

/** Like `request`, but a signed-out reply sends the browser to /treino/entrar. */
export async function call<T>(method: string, args?: object): Promise<T> {
	try {
		return await request<T>(method, args);
	} catch (e) {
		if (e instanceof SessionExpired) goToLogin();
		throw e;
	}
}

export async function logout(): Promise<void> {
	try {
		await send('/api/logout', {});
	} catch {
		// Offline: the cookie stays, but the local data is cleared by the caller anyway.
	}
}

/** The message to show, whatever the error. */
export function errorText(e: unknown): string {
	if (e instanceof Offline) return 'Sem conexão. Confira a internet e tente de novo.';
	if (e instanceof SessionExpired) return 'Sua sessão expirou. Entre de novo.';
	if (e instanceof Error) return e.message;
	return 'Algo deu errado. Tente de novo.';
}
