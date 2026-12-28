/**
 * Image formats Corkboard rejects: HEIC and JPEG XL, which only Safari displays, and animated
 * AVIF, whose metadata Corkboard can't remove.
 */
export type UnsupportedImageFormat = 'HEIC' | 'JPEG XL' | 'animated AVIF';

/** Brands of HEIF files that aren't AVIF, which every browser displays. */
const heicBrands = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

/** Pixels a picture is kept at, more than a projector or a classroom screen shows of one. */
const maxPixels = 2560 * 1920;

/** Files this small aren't worth making smaller, in bytes. */
const smallFile = 400_000;

/** How much of its size a picture has to lose for a new copy to be worth it. */
const worthwhile = 0.8;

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

/** Whether an image moves, which a redrawn copy wouldn't. */
export function isAnimated(bytes: Uint8Array): boolean {
	if (ascii(bytes.subarray(0, 3)) === 'GIF') return true;
	if (ascii(bytes.subarray(8, 16)) === 'WEBPVP8X') return (bytes[20] & 0x02) !== 0;
	if (ascii(bytes.subarray(1, 4)) === 'PNG') {
		// an animated PNG says so in a chunk of its own, somewhere before the picture
		const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		for (let offset = 8; offset + 8 <= bytes.length; offset += view.getUint32(offset) + 12) {
			const chunk = ascii(bytes.subarray(offset + 4, offset + 8));
			if (chunk === 'acTL') return true;
			if (chunk === 'IDAT') return false;
		}
	}
	return false;
}

/** Whether an image is a still in one of the formats photos come in. */
function isStill(bytes: Uint8Array): boolean {
	const known =
		(bytes[0] === 0xff && bytes[1] === 0xd8) ||
		ascii(bytes.subarray(1, 4)) === 'PNG' ||
		ascii(bytes.subarray(8, 12)) === 'WEBP' ||
		ascii(bytes.subarray(4, 12)) === 'ftypavif';
	return known && !isAnimated(bytes);
}

/** Draws an image on a canvas, no larger than `maxPixels`. Fails when the browser can't. */
async function draw(file: Blob): Promise<HTMLCanvasElement> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();

		const scale = Math.min(1, Math.sqrt(maxPixels / (image.naturalWidth * image.naturalHeight)));
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
		canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
		const context = canvas.getContext('2d');
		if (!context) throw new Error('no canvas');
		context.imageSmoothingQuality = 'high';
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
		return canvas;
	} finally {
		URL.revokeObjectURL(url);
	}
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, 0.88));
}

/** Whether any of a drawing shows what is behind it, which JPEG can't. */
function isTransparent(canvas: HTMLCanvasElement): boolean {
	const context = canvas.getContext('2d');
	if (!context) return true;
	// a strip at a time, so that a large picture isn't copied whole
	const rows = 256;
	for (let y = 0; y < canvas.height; y += rows) {
		const height = Math.min(rows, canvas.height - y);
		const { data } = context.getImageData(0, y, canvas.width, height);
		for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
	}
	return false;
}

/** Re-encodes an image as JPEG, which only works in browsers that can decode it. */
export async function convertToJpeg(file: Blob): Promise<Blob | undefined> {
	try {
		return (await encode(await draw(file), 'image/jpeg')) ?? undefined;
	} catch {
		return undefined;
	}
}

async function redraw(file: Blob): Promise<Blob> {
	try {
		if (!isStill(new Uint8Array(await file.arrayBuffer()))) return file;
		const canvas = await draw(file);
		let smaller = await encode(canvas, 'image/webp');
		// Safari can't write WebP and gives a PNG instead, far larger than a JPEG for a photo
		if (smaller?.type !== 'image/webp' && !isTransparent(canvas)) {
			smaller = await encode(canvas, 'image/jpeg');
		}
		return smaller && smaller.size < file.size * worthwhile ? smaller : file;
	} catch (error) {
		console.error('Failed to shrink an image', error);
		return file;
	}
}

/** The picture being shrunk now. A quiz's go one by one, as each takes much memory when open. */
let shrinking: Promise<unknown> = Promise.resolve();

/**
 * Makes a photo as small as a game needs. A phone's come at several megabytes, which every
 * player would download over the same Wi-Fi. Moving pictures are left as they are.
 */
export async function shrinkImage(file: Blob): Promise<Blob> {
	if (file.size <= smallFile) return file;
	const shrunk = shrinking.then(() => redraw(file));
	shrinking = shrunk;
	return await shrunk;
}

/**
 * Makes an image ready for Corkboard: small enough to send around, and converted to JPEG if it
 * is in a format Corkboard rejects and the browser can decode.
 */
export async function prepareImage(
	file: Blob
): Promise<{ file: Blob } | { unsupported: UnsupportedImageFormat }> {
	const format = unsupportedImageFormat(
		new Uint8Array(await file.slice(0, signatureLength).arrayBuffer())
	);
	if (!format) return { file: await shrinkImage(file) };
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
