import { describe, expect, it } from 'bun:test';
import { prepareImage, unsupportedImageFormat } from '../src/lib/media/convertImage';

function ftyp(...brands: string[]): Uint8Array<ArrayBuffer> {
	const [major, ...compatible] = brands;
	const text = 'ftyp' + major + '\0\0\0\0' + compatible.join('');
	const bytes = new Uint8Array(4 + text.length);
	new DataView(bytes.buffer).setUint32(0, bytes.length);
	bytes.set(
		[...text].map((c) => c.charCodeAt(0)),
		4
	);
	return bytes;
}

describe('unsupportedImageFormat', () => {
	it('detects HEIC by its brands', () => {
		expect(unsupportedImageFormat(ftyp('heic', 'mif1', 'heic'))).toBe('HEIC');
		expect(unsupportedImageFormat(ftyp('mif1', 'mif1', 'heix'))).toBe('HEIC');
	});

	it('detects animated AVIF', () => {
		expect(unsupportedImageFormat(ftyp('avis', 'avif', 'avis', 'msf1'))).toBe('animated AVIF');
	});

	it('keeps AVIF whose brand is listed late', async () => {
		const brands = ['mif1', ...Array.from({ length: 20 }, () => 'miaf'), 'avif'];
		const file = new Blob([ftyp(...brands)]);
		expect(await prepareImage(file)).toEqual({ file });
	});

	it('lets AVIF through, even with HEIF brands', () => {
		expect(unsupportedImageFormat(ftyp('avif', 'mif1', 'miaf'))).toBeUndefined();
		expect(unsupportedImageFormat(ftyp('mif1', 'avif', 'mif1'))).toBeUndefined();
	});

	it('detects JPEG XL codestreams and containers', () => {
		expect(unsupportedImageFormat(new Uint8Array([0xff, 0x0a, 0xfa, 0x7f]))).toBe('JPEG XL');
		const container = new Uint8Array([
			0, 0, 0, 0x0c, 0x4a, 0x58, 0x4c, 0x20, 0x0d, 0x0a, 0x87, 0x0a
		]);
		expect(unsupportedImageFormat(container)).toBe('JPEG XL');
	});

	it('ignores other images', () => {
		expect(unsupportedImageFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeUndefined();
		expect(unsupportedImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeUndefined();
		expect(unsupportedImageFormat(new Uint8Array())).toBeUndefined();
	});
});
