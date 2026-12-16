import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { readFileSync } from 'node:fs';
import ConfirmDialog from './ConfirmDialog.svelte';

const props = { open: true, title: 'Remover este treino do histórico?', text: 'Não dá para desfazer.', onconfirm: () => {}, oncancel: () => {} };

describe('ConfirmDialog', () => {
	it('is a modal dialog titled by its question, with Cancelar and Remover', () => {
		const html = render(ConfirmDialog, { props }).body;
		expect(html).toContain('<dialog');
		expect(html).toMatch(/role="alertdialog"/);
		const id = html.match(/aria-labelledby="([^"]+)"/)![1];
		expect(html).toContain(`id="${id}"`);
		expect(html).toContain('Remover este treino do histórico?');
		expect(html).toContain('Não dá para desfazer.');
		expect(html).toContain('>Cancelar<');
		expect(html).toContain('>Remover<');
	});
	it('shows progress and the error while removing', () => {
		const html = render(ConfirmDialog, { props: { ...props, busy: true, error: 'Sem conexão' } }).body;
		expect(html).toContain('Removendo…');
		expect(html).toMatch(/role="alert"[^>]*>Sem conexão/);
	});
});

describe('removals confirm in the dialog, not at the end of the page', () => {
	for (const page of ['historico/+page.svelte', 'historico/[id]/+page.svelte', 'medidas/+page.svelte', 'cardio/+page.svelte']) {
		it(page, () => {
			const src = readFileSync(new URL(`../../routes/${page}`, import.meta.url), 'utf8');
			expect(src).toContain('<ConfirmDialog');
			expect(src).not.toContain('role="alertdialog"');
		});
	}
});
