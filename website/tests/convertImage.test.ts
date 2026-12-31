import { describe, expect, it } from 'bun:test';
import {
	isAnimated,
	isSvg,
	isVastPng,
	prepareImage,
	unsupportedImageFormat
} from '../src/lib/media/convertImage';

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

describe('isAnimated', () => {
	const bytes = (...parts: (string | number[])[]) =>
		new Uint8Array(
			parts.flatMap((part) =>
				typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part
			)
		);
	const chunk = (name: string, size: number) =>
		bytes(
			[0, 0, 0, size],
			name,
			Array.from({ length: size + 4 }, () => 0)
		);
	const png = (...chunks: Uint8Array[]) =>
		new Uint8Array([...bytes([0x89], 'PNG\r\n', [0x1a, 0x0a]), ...chunks.flatMap((c) => [...c])]);

	it('tells moving PNGs from still ones', () => {
		expect(isAnimated(png(chunk('IHDR', 13), chunk('acTL', 8), chunk('IDAT', 4)))).toBe(true);
		expect(isAnimated(png(chunk('IHDR', 13), chunk('IDAT', 4)))).toBe(false);
	});

	it('tells moving WebPs from still ones', () => {
		const webp = (flags: number) => bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8X', [10, 0, 0, 0, flags]);
		expect(isAnimated(webp(0x12))).toBe(true);
		expect(isAnimated(webp(0x10))).toBe(false);
	});

	it('leaves every GIF alone', () => {
		expect(isAnimated(bytes('GIF89a'))).toBe(true);
	});
});

describe('images the server would turn down', () => {
	const bytes = (text: string) => new TextEncoder().encode(text);

	it('knows an SVG by its start, and no other markup', () => {
		expect(isSvg(bytes('<svg xmlns="x">'))).toBe(true);
		expect(isSvg(bytes('\ufeff<?xml version="1.0"?>\n<!-- a --><svg\nwidth="1">'))).toBe(true);
		expect(isSvg(bytes('<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x" ['))).toBe(true);
		expect(isSvg(bytes('<html><body>'))).toBe(false);
	});

	it('reads how many pixels a PNG has', () => {
		const png = new Uint8Array(24);
		png.set([0x89, 0x50, 0x4e, 0x47]);
		const view = new DataView(png.buffer);
		view.setUint32(16, 800);
		view.setUint32(20, 600);
		expect(isVastPng(png)).toBe(false);
		view.setUint32(16, 10_000);
		view.setUint32(20, 6000);
		expect(isVastPng(png)).toBe(true);
	});
});
