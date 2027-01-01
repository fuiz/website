import { downloadBlob } from '$lib/files/download';
import { safeFileName } from '$lib/files/fileNames';
import { loadJSZip } from '$lib/files/zip';

/** Saves an empty spreadsheet to write questions in, which can then be imported. */
export async function downloadSpreadsheetTemplate(name: string) {
	const [{ templateRows, xlsxFiles }, Zip] = await Promise.all([
		import('$lib/spreadsheet/template'),
		loadJSZip()
	]);
	const archive = new Zip();
	const files = xlsxFiles(templateRows(), [44, 20, 20, 20, 20, 16, 26, 44]);
	for (const [path, text] of Object.entries(files)) archive.file(path, text);
	const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
	const sheet = await archive.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
	downloadBlob([sheet], `${safeFileName(name)}.xlsx`, { type });
}
