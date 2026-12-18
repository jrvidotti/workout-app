import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { readFileSync } from 'node:fs';
import NoteDialog from './NoteDialog.svelte';

const props = { open: true, exercise: 'Puxada aberta', note: '', onsave: () => {}, onclose: () => {} };

describe('NoteDialog', () => {
	it('is a dialog titled Anotação, with the exercise, a text box of 16 px and Salvar', () => {
		const html = render(NoteDialog, { props }).body;
		expect(html).toContain('<dialog');
		const id = html.match(/aria-labelledby="([^"]+)"/)![1];
		expect(html).toContain(`id="${id}"`);
		expect(html).toContain('Puxada aberta');
		expect(html).toMatch(/<textarea[^>]*class="[^"]*text-base/);
		expect(html).toContain('>Salvar<');
		expect(html).not.toContain('Apagar anotação');
	});
	it('offers to remove a note that exists', () => {
		expect(render(NoteDialog, { props: { ...props, note: 'Banco na altura 4' } }).body).toContain('Apagar anotação');
	});
	it('opens from an icon in the exercise screen, which also shows the note', () => {
		const src = readFileSync(new URL('../../routes/exercicio/[pos]/+page.svelte', import.meta.url), 'utf8');
		expect(src).toContain('<NoteDialog');
		expect(src).toContain('Anotar sobre este exercício');
		expect(src).toContain('Sua anotação');
	});
});
