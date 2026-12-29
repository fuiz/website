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

/** Whether an image is an SVG, a drawing without pixels, which Corkboard doesn't know. */
export function isSvg(bytes: Uint8Array): boolean {
	const start = new TextDecoder().decode(bytes).trimStart();
	// Illustrator writes so much before the drawing that only its doctype is within reach
	return start.startsWith('<') && /<(?:!DOCTYPE )?svg[\s>]/i.test(start);
}

/** Whether a PNG has more pixels than are kept. A plain drawing can in a file that is small. */
export function isVastPng(bytes: Uint8Array): boolean {
	if (bytes.length < 24 || ascii(bytes.subarray(1, 4)) !== 'PNG') return false;
	const view = new DataView(bytes.buffer, bytes.byteOffset);
	return view.getUint32(16) * view.getUint32(20) > maxPixels;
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

/**
 * Draws an image on a canvas, no larger than `maxPixels`, or just as large to `enlarge` it. Fails when the
 * browser can't.
 */
async function draw(file: Blob, enlarge = false): Promise<HTMLCanvasElement> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();

		const largest = Math.sqrt(maxPixels / (image.naturalWidth * image.naturalHeight));
		const scale = enlarge ? largest : Math.min(1, largest);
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
		const tooMany = isVastPng(new Uint8Array(await file.slice(0, signatureLength).arrayBuffer()));
		return smaller && (tooMany || smaller.size < file.size * worthwhile) ? smaller : file;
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
	const start = new Uint8Array(await file.slice(0, signatureLength).arrayBuffer());
	if (isSvg(start)) return await drawSvg(file);
	if (file.size <= smallFile && !isVastPng(start)) return file;
	const shrunk = shrinking.then(() => redraw(file));
	shrinking = shrunk;
	return await shrunk;
}

/** An SVG as an ordinary picture. One the browser can't draw stays, to be turned down as no image. */
async function drawSvg(file: Blob): Promise<Blob> {
	try {
		// Files don't always say what they are, and browsers don't look for an SVG themselves
		const svg = new Blob([file], { type: 'image/svg+xml' });
		return (await encode(await draw(svg, true), 'image/png')) ?? file;
	} catch {
		return file;
	}
}

/**
 * Makes an image ready for Corkboard: small enough to send around, and converted to JPEG if it
 * is in a format Corkboard rejects and the browser can decode.
 */
export async function prepareImage(
	file: Blob
): Promise<{ file: Blob } | { unsupported: UnsupportedImageFormat }> {
	const start = new Uint8Array(await file.slice(0, signatureLength).arrayBuffer());
	const format = unsupportedImageFormat(start);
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
