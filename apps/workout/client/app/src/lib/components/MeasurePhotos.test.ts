import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { readFileSync } from 'node:fs';
import MeasurePhotos from './MeasurePhotos.svelte';

vi.mock('$lib/api', () => ({ Offline: class extends Error {}, call: vi.fn(), errorText: String }));

const days = [
	{ date: '2026-12-17', weight_kg: 92.7, waist_cm: 100, note: null, front_photo: true, side_photo: false },
	{ date: '2026-11-17', weight_kg: 94, waist_cm: 102, note: null, front_photo: true, side_photo: true }
];
const props = { days, onclose: () => {}, onchange: () => {} };

describe('MeasurePhotos', () => {
	it("shows the day's front and side, offers another day to compare and a way to remove a photo", () => {
		const html = render(MeasurePhotos, { props: { ...props, date: '2026-12-17' } }).body;
		expect(html).toContain('Fotos de ');
		expect(html).toContain('Comparar com');
		expect(html).toContain('Não comparar');
		expect(html).toMatch(/>Frente</);
		expect(html).toMatch(/>Perfil</);
		expect(html).toContain('Sem foto');
		expect(html.match(/Remover foto/g)?.length).toBe(1);
	});
	it('shows nothing when no day is open', () => {
		const html = render(MeasurePhotos, { props: { ...props, date: null } }).body;
		expect(html).not.toContain('Fotos de ');
	});
});

describe('measurement page', () => {
	const src = readFileSync(new URL('../../routes/medidas/+page.svelte', import.meta.url), 'utf8');
	it('picks a front and a side photo, shrunk on the phone, sent only after the numbers', () => {
		expect(src).toContain('shrinkPhoto(file)');
		expect(src).toMatch(/await call\('saveMeasurement', args\);[\s\S]*await sendPhotos\(date\)/);
		expect(src).not.toMatch(/queue\.enqueue\(\{ method: 'saveMeasurementPhoto'/);
	});
});
