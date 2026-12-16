import { describe, expect, it } from 'vitest';
import { canSend, lines, type ChatView } from './coach';

const view = (over: Partial<ChatView> = {}): ChatView => ({ enabled: true, status: 'Idle', error: null, entries: [], ...over });

describe('canSend', () => {
	it('needs text, a key on the server and no answer under way', () => {
		expect(canSend(view(), 'oi')).toBe(true);
		expect(canSend(view(), '   ')).toBe(false);
		expect(canSend(view({ status: 'Working' }), 'oi')).toBe(false);
		expect(canSend(view({ status: 'Waiting' }), 'oi')).toBe(true);
		expect(canSend(view({ status: 'Failed' }), 'oi')).toBe(true);
		expect(canSend(view({ enabled: false }), 'oi')).toBe(false);
		expect(canSend(null, 'oi')).toBe(false);
		expect(canSend(view(), 'x'.repeat(4001))).toBe(false);
	});
});

describe('lines', () => {
	it('splits bold runs and bullets, and keeps the rest as text', () => {
		expect(lines('Troquei o **supino** por flexão.\n- 3 × 12\n* <b>x</b>\n## Título')).toEqual([
			{ bullet: false, runs: [{ text: 'Troquei o ', bold: false }, { text: 'supino', bold: true }, { text: ' por flexão.', bold: false }] },
			{ bullet: true, runs: [{ text: '3 × 12', bold: false }] },
			{ bullet: true, runs: [{ text: '<b>x</b>', bold: false }] },
			{ bullet: false, runs: [{ text: 'Título', bold: false }] }
		]);
	});

	it('keeps an empty line, and a lone pair of asterisks as text', () => {
		expect(lines('a\n\nb ****')).toEqual([
			{ bullet: false, runs: [{ text: 'a', bold: false }] },
			{ bullet: false, runs: [] },
			{ bullet: false, runs: [{ text: 'b ****', bold: false }] }
		]);
	});
});
