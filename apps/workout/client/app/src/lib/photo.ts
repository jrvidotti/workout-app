// Progress photos taken with a measurement: shrunk on the phone before they are sent, so a 12 MP picture
// leaves as a JPEG of about 300 KB, under the server's 3 MB limit.

export type PhotoKind = 'front' | 'side';

export const photoKinds: { kind: PhotoKind; label: string; field: 'front_photo' | 'side_photo' }[] = [
	{ kind: 'front', label: 'Frente', field: 'front_photo' },
	{ kind: 'side', label: 'Perfil', field: 'side_photo' }
];

export const PHOTO_MAX_SIDE = 1600;

/** The size that fits `max` on the longest side, never larger than the original. */
export function fitSize(width: number, height: number, max = PHOTO_MAX_SIDE): { width: number; height: number } {
	const scale = Math.min(1, max / Math.max(width, height));
	return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

/** The picked file as a JPEG data URL no larger than PHOTO_MAX_SIDE, turned the way the phone shows it. */
export async function shrinkPhoto(file: File): Promise<string> {
	const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
	try {
		const { width, height } = fitSize(bitmap.width, bitmap.height);
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
		return canvas.toDataURL('image/jpeg', 0.82);
	} finally {
		bitmap.close();
	}
}
