import { describe, expect, it } from 'vitest';
import { fitSize, photoKinds, base64Of } from './photo';

describe('photo', () => {
	it('shrinks the longest side to the limit and keeps the shape', () => {
		expect(fitSize(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
		expect(fitSize(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
		expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
	});

	it('names the two photos of a day', () => {
		expect(photoKinds.map((k) => k.label)).toEqual(['Frente', 'Perfil']);
	});

	it('takes the base64 out of a data URL', () => {
		expect(base64Of('data:image/jpeg;base64,/9j/AA==')).toBe('/9j/AA==');
	});
});
