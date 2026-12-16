import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dayMark } from './format.ts';

describe('dayMark', () => {
	it('fits the week circle whatever was done that day', () => {
		expect(dayMark([])).toBe('');
		expect(dayMark(['A'])).toBe('A');
		expect(dayMark(['A', 'A'])).toBe('A');
		expect(dayMark(['A', 'B'])).toBe('AB');
		expect(dayMark(['A', 'A', 'B', 'B'])).toBe('AB');
		expect(dayMark(['A', 'B', 'C'])).toBe('3');
	});
});

describe('no zoom on the iPhone', () => {
	const css = readFileSync(new URL('../app.css', import.meta.url), 'utf8');
	it('keeps form fields at 16 px so Safari does not zoom in on focus', () => {
		expect(css).toMatch(/input,\s*select,\s*textarea\s*\{[^}]*font-size:\s*max\(16px, 1em\)/);
	});
	it('never lets the page get wider than the screen', () => {
		expect(css).toMatch(/overflow-x:\s*clip/);
	});
});
