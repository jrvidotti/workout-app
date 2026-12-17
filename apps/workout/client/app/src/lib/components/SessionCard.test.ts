import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { readFileSync } from 'node:fs';
import SessionCard from './SessionCard.svelte';

const START = Date.parse('2026-12-17T10:00:00Z');
const base = { href: '/treino/sessao', code: 'C', title: 'Força: peito, costas e ombros', startedAt: START };

describe('SessionCard on Início', () => {
	it('shows the workout and its total time', () => {
		const html = render(SessionCard, { props: { ...base, restEndsAt: null, now: START + 725_000 } }).body;
		expect(html).toContain('Em andamento');
		expect(html).toContain('Treino C · Força: peito, costas e ombros');
		expect(html).toMatch(/aria-label="Tempo total"[^>]*>[\s\S]*12:05/);
		expect(html).not.toContain('Descanso');
	});
	it('shows the rest counting down while it runs', () => {
		const now = START + 60_000;
		const html = render(SessionCard, { props: { ...base, restEndsAt: now + 90_000, now } }).body;
		expect(html).toMatch(/aria-label="Descanso"[^>]*>[\s\S]*01:30/);
	});
	it('hides the rest once it is over', () => {
		const now = START + 60_000;
		const html = render(SessionCard, { props: { ...base, restEndsAt: now - 1, now } }).body;
		expect(html).not.toContain('Descanso');
	});
	it('Início uses it for the session in progress', () => {
		const src = readFileSync(new URL('../../routes/+page.svelte', import.meta.url), 'utf8');
		expect(src).toContain('<SessionCard');
	});
});
