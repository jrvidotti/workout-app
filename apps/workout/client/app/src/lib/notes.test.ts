import { describe, expect, it } from 'vitest';
import { noteFor, noteKey, withNote } from './notes.ts';

const squat = { exercise_id: 'Barbell_Squat', name: 'Agachamento' };
const plank = { exercise_id: null, name: 'Prancha  Lateral' };

describe('exercise notes', () => {
	it('files a note by the exercise id, else by the name in lower case', () => {
		expect(noteKey('Barbell_Squat', 'Agachamento')).toBe('Barbell_Squat');
		expect(noteKey(null, ' Prancha  Lateral ')).toBe('name:prancha lateral');
		expect(noteKey('', '')).toBe('');
	});

	it('adds, replaces and removes a note, newest first', () => {
		let notes = withNote([], squat, '  Banco na altura 4 ', '2026-12-18 07:40');
		notes = withNote(notes, plank, '30 s de cada lado', '2026-12-18 07:41');
		expect(notes.map((n) => n.exercise_key)).toEqual(['name:prancha lateral', 'Barbell_Squat']);
		expect(noteFor(notes, squat)?.note).toBe('Banco na altura 4');
		notes = withNote(notes, squat, 'Subir 2 kg', '2026-12-18 07:42');
		expect(notes[0].note).toBe('Subir 2 kg');
		expect(notes.length).toBe(2);
		notes = withNote(notes, squat, '   ', '2026-12-18 07:43');
		expect(noteFor(notes, squat)).toBe(null);
		expect(noteFor(undefined, plank)).toBe(null);
	});

	it('finds the note when the same exercise is in another workout under another name', () => {
		const notes = withNote([], squat, 'Joelho', 'x');
		expect(noteFor(notes, { exercise_id: 'Barbell_Squat', name: 'Agachamento livre' })?.note).toBe('Joelho');
	});
});
