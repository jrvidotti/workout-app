// The assistant chat (workout.services.coach): what the server sends and the small rules the screen needs.
// The conversation lives on the server only; nothing of it is kept on the phone.

export type ChangeStatus = 'pending' | 'done' | 'declined' | 'failed';

export type ChatEntry =
	| { kind: 'user'; text: string }
	| { kind: 'assistant'; text: string }
	| { kind: 'tool'; label: string }
	| { kind: 'change'; id: string; status: ChangeStatus; title: string; lines: string[]; reason: string };

export interface ChatView {
	/** False until the server has its Claude API key. */
	enabled: boolean;
	status: 'Idle' | 'Working' | 'Waiting' | 'Failed';
	error: string | null;
	entries: ChatEntry[];
}

export const MAX_TEXT = 4000;
export const POLL_MS = 2000;

/** Ideas shown on an empty conversation; a tap puts the text in the box. */
export const SUGGESTIONS = [
	'Troque um exercício do treino A por outro com halteres',
	'Monte um treino curto de 30 minutos para dias corridos',
	'Como está minha frequência nas últimas semanas?'
];

export const canSend = (v: ChatView | null, text: string) =>
	!!v && v.enabled && v.status !== 'Working' && text.trim().length > 0 && text.trim().length <= MAX_TEXT;

export interface Run {
	text: string;
	bold: boolean;
}

/**
 * An answer as lines of plain text with **bold** runs, so it is drawn as text (never as HTML).
 * A line that starts with "- " or "* " becomes a bullet.
 */
export function lines(text: string): { bullet: boolean; runs: Run[] }[] {
	return text
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((raw) => {
			const m = /^\s*[-*]\s+(.*)$/.exec(raw);
			const body = m ? m[1] : raw.replace(/^#{1,6}\s+/, '');
			const runs: Run[] = body
				.split(/(\*\*[^*]+\*\*)/)
				.filter((p) => p !== '')
				.map((p) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }));
			return { bullet: !!m, runs };
		});
}

export const CHANGE_LABEL: Record<ChangeStatus, string> = {
	pending: 'Esperando você',
	done: 'Gravada',
	declined: 'Recusada',
	failed: 'Não gravada'
};
