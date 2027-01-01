import type JSZip from 'jszip';
import { parse } from 'smol-toml';
import { findBeside, imageType, isOwnFile } from '$lib/files/fileNames';
import { loadJSZip } from '$lib/files/zip';
import { prepareImage } from '$lib/media/convertImage';
import type { Rows } from '$lib/spreadsheet/read';
import { type Base64Media, type IdlessFullFuizConfig, mapIdlessSlidesMedia } from '$lib/types';
import { readFuiz } from './fuizFile';

/** What was wrong with the files opened, by their names. */
export type ImportProblems = {
	/** Those that held no fuiz */
	failed: string[];
	/** Those whose fuiz mentions pictures that didn't come along */
	withoutPictures: string[];
};

/**
 * Every fuiz in a file: a bare `.toml`, a `.zip` of one fuiz and its images, an archive of
 * several, as `downloadFuizzes` makes, or a spreadsheet with a question in each row. What can't
 * be read is noted in `problems`, and doesn't keep the rest of an archive from opening.
 */
export async function loadFuizzes(
	file: Blob,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig[]> {
	try {
		return await openFuizzes(file, name, problems);
	} catch (error) {
		console.error('Failed to open', name, error);
		problems.failed.push(name);
		return [];
	}
}

/** A name for the quiz in a file that doesn't say one */
const nameWithout = (name: string) =>
	name
		.replace(/\.[^.]*$/, '')
		.replace(/_/g, ' ')
		.trim();

/** The quiz of a spreadsheet, which most teachers already have some in. */
async function quizFrom(rows: Promise<Rows> | Rows, name: string): Promise<IdlessFullFuizConfig> {
	const [{ quizFromRows }, { ownNames }] = await Promise.all([
		import('$lib/spreadsheet/quiz'),
		import('$lib/spreadsheet/template')
	]);
	return quizFromRows(await rows, nameWithout(name), ownNames());
}

/** Goes by how it starts, as a phone or a mail program may have saved it under another name. */
async function isZip(file: Blob): Promise<boolean> {
	return (await file.slice(0, 2).text()) === 'PK';
}

/** A film dropped by mistake isn't read to the end just to find no fuiz in it. */
const MAX_TOML_BYTES = 200_000_000;

async function openFuizzes(
	file: Blob,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig[]> {
	if (!(await isZip(file))) {
		if (file.size > MAX_TOML_BYTES) throw new Error('too large for a fuiz');
		if (/\.(csv|tsv)$/i.test(name) || /^text\/(csv|tab-separated-values)/.test(file.type)) {
			const { decodeText, readCsv } = await import('$lib/spreadsheet/read');
			const text = decodeText(new Uint8Array(await file.arrayBuffer()));
			return [await quizFrom(readCsv(text), name)];
		}
		return [await loadSingleToml(file, name, problems)];
	}

	const archive = await new (await loadJSZip())().loadAsync(await file.arrayBuffer());
	const paths = Object.keys(archive.files);
	if (paths.includes('xl/workbook.xml')) {
		const { readXlsx } = await import('$lib/spreadsheet/read');
		return [
			await quizFrom(
				readXlsx(paths, (path) => archive.files[path].async('string')),
				name
			)
		];
	}
	const entries = Object.values(archive.files).filter(
		(entry) => isOwnFile(entry.name) && /\.(toml|zip)$/i.test(entry.name)
	);
	if (entries.length === 0) throw new Error('no fuiz in the archive');
	if (entries.length === 1 && /\.toml$/i.test(entries[0].name)) {
		return [await loadZip(archive, name, problems)];
	}

	// One after the other, as each takes several times its size in memory while it opens
	const opened: IdlessFullFuizConfig[] = [];
	for (const entry of entries) {
		const inside = new Blob([await entry.async('arraybuffer')]);
		const insideName = entry.name.slice(entry.name.lastIndexOf('/') + 1);
		opened.push(...(await loadFuizzes(inside, insideName, problems)));
	}
	return opened;
}

async function loadZip(
	archive: JSZip,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig> {
	const paths = Object.keys(archive.files).filter(isOwnFile);
	const quizPath = paths.find((path) => /\.toml$/i.test(path));
	if (!quizPath) throw new Error('no fuiz in the archive');

	// Decoded here, as that drops the mark Windows editors put at the start of a text
	const text = new TextDecoder().decode(await archive.files[quizPath].async('uint8array'));
	const fuiz = readFuiz(parse(text));

	/** Each picture is read once, however many slides show it. */
	const read = new Map<string, Promise<string>>();

	async function readPicture(path: string): Promise<string> {
		const original = new Blob([await archive.files[path].async('arraybuffer')], {
			type: imageType(path)
		});
		// formats Corkboard rejects are kept when they can't be converted, so the game start explains why
		const prepared = await prepareImage(original);
		const file = 'file' in prepared ? prepared.file : original;
		return `data:${file.type};base64,` + new Uint8Array(await file.arrayBuffer()).toBase64();
	}

	let missing = false;
	const opened = await mapIdlessSlidesMedia(
		fuiz,
		async (media): Promise<Base64Media | undefined> => {
			if (!media?.Image) return undefined;
			if ('Base64' in media.Image) return { Image: { Base64: media.Image.Base64 } };
			if (!('Url' in media.Image)) {
				missing = true;
				return undefined;
			}
			const { url, alt } = media.Image.Url;
			const path = findBeside(paths, quizPath, url);
			// a picture that isn't in the archive is left out rather than shown broken
			if (path === undefined) {
				missing = true;
				return undefined;
			}
			const picture = read.get(path) ?? readPicture(path);
			read.set(path, picture);
			// Known by what it shows, not by its name: two files can both hold a "photo.png"
			return { Image: { Base64: { alt, data: await picture } } };
		}
	);
	if (missing) problems.withoutPictures.push(name);
	return opened;
}

/** A fuiz on its own. The pictures it only names are in the archive it came from. */
async function loadSingleToml(
	file: Blob,
	name: string,
	problems: ImportProblems
): Promise<IdlessFullFuizConfig> {
	let missing = false;
	const opened = await mapIdlessSlidesMedia(
		readFuiz(parse(await file.text())),
		async (media): Promise<Base64Media | undefined> => {
			if (!media?.Image) return undefined;
			if ('Base64' in media.Image) return { Image: { Base64: media.Image.Base64 } };
			missing = true;
			return undefined;
		}
	);
	if (missing) problems.withoutPictures.push(name);
	return opened;
}
