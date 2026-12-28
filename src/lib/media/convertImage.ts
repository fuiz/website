/**
 * Image formats Corkboard rejects: HEIC and JPEG XL, which only Safari displays, and animated
 * AVIF, whose metadata Corkboard can't remove.
 */
export type UnsupportedImageFormat = 'HEIC' | 'JPEG XL' | 'animated AVIF';

/** Brands of HEIF files that aren't AVIF, which every browser displays. */
const heicBrands = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

/** Largest canvas iOS Safari draws into, in pixels. */
const maxCanvasPixels = 16_777_216;

/** Bytes read to find a file's format, enough for the longest brand lists in practice. */
const signatureLength = 1024;

function ascii(bytes: Uint8Array): string {
	return String.fromCharCode(...bytes);
}

/**
 * Tells whether `bytes`, the start of an image file, is in a format Corkboard rejects. File
 * extensions and MIME types aren't reliable for these formats, so the file's own signature is
 * checked.
 */
export function unsupportedImageFormat(bytes: Uint8Array): UnsupportedImageFormat | undefined {
	if (bytes[0] === 0xff && bytes[1] === 0x0a) return 'JPEG XL';
	if (ascii(bytes.subarray(4, 12)) === 'JXL \r\n\x87\n') return 'JPEG XL';

	if (ascii(bytes.subarray(4, 8)) !== 'ftyp') return undefined;
	const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
	const brands: string[] = [];
	for (let offset = 8; offset + 4 <= Math.min(size, bytes.length); offset += 4) {
		// the minor version sits between the major and compatible brands
		if (offset !== 12) brands.push(ascii(bytes.subarray(offset, offset + 4)));
	}
	if (brands.includes('avis')) return 'animated AVIF';
	if (brands.includes('avif')) return undefined;
	return brands.some((brand) => heicBrands.has(brand)) ? 'HEIC' : undefined;
}

/**
 * Re-encodes an image as JPEG through a canvas, which only works in browsers that can decode it.
 * Large images are scaled down to fit the canvas size iOS allows.
 */
export async function convertToJpeg(file: Blob): Promise<Blob | undefined> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();

		const scale = Math.min(
			1,
			Math.sqrt(maxCanvasPixels / (image.naturalWidth * image.naturalHeight))
		);
		const canvas = document.createElement('canvas');
		canvas.width = Math.floor(image.naturalWidth * scale);
		canvas.height = Math.floor(image.naturalHeight * scale);
		canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);

		return (
			(await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))) ??
			undefined
		);
	} catch {
		return undefined;
	} finally {
		URL.revokeObjectURL(url);
	}
}

/**
 * Makes an image ready for Corkboard, converting formats it rejects to JPEG when the browser can
 * decode them.
 */
export async function prepareImage(
	file: Blob
): Promise<{ file: Blob } | { unsupported: UnsupportedImageFormat }> {
	const format = unsupportedImageFormat(
		new Uint8Array(await file.slice(0, signatureLength).arrayBuffer())
	);
	if (!format) return { file };
	const converted = await convertToJpeg(file);
	return converted ? { file: converted } : { unsupported: format };
}

/** The image as a data URL, or `undefined` when the browser can't show it, like any other file. */
export async function readImage(file: Blob): Promise<string | undefined> {
	const data = await new Promise<string | undefined>((resolve) => {
		const reader = new FileReader();
		reader.addEventListener('load', () => resolve(reader.result?.toString()));
		reader.addEventListener('error', () => resolve(undefined));
		reader.readAsDataURL(file);
	});
	if (data === undefined) return undefined;
	return new Promise((resolve) => {
		const image = new Image();
		image.addEventListener('load', () => resolve(data));
		image.addEventListener('error', () => resolve(undefined));
		image.src = data;
	});
}
