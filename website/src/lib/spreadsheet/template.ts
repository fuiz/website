import { exampleQuestion } from '$lib/landing/firstQuestion';
import * as m from '$lib/paraglide/messages.js';
import { type Locale, locales } from '$lib/paraglide/runtime';
import type { OwnNames } from './quiz';
import type { Rows } from './read';

const namesIn = (locale?: Locale) => ({
	question: m.question({}, { locale }),
	answer: m.answer({}, { locale }),
	time: m.time_in_seconds({}, { locale }),
	correct: m.correct_answers_places({}, { locale }),
	explanation: m.explanation({}, { locale })
});

/** The names of the columns in every language, as a template may come from a page in another one */
export const ownNames = (): OwnNames => locales.map((locale) => namesIn(locale));

/** A sheet to write questions in, with the example of the main page */
export function templateRows(): Rows {
	const names = namesIn();
	const { title, answers } = exampleQuestion();
	return [
		[
			names.question,
			...[1, 2, 3, 4].map((number) => `${names.answer} ${number}`),
			names.time,
			names.correct,
			names.explanation
		],
		[title, ...answers, '30', '1', '']
	];
}

const encode = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const SHEET = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const LINKS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const KIND = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/**
 * The files inside an `.xlsx` of these rows, the first of them in bold. A `.csv` would be
 * simpler, but Excel puts all of it in one column where a comma is part of numbers.
 */
export function xlsxFiles(rows: Rows, widths: number[]): Record<string, string> {
	const cells = rows.map((row, r) => {
		const written = row.map((cell, c) => {
			const place = `${String.fromCharCode(65 + c)}${r + 1}`;
			const style = r === 0 ? ' s="1"' : '';
			if (!cell) return '';
			if (/^\d+$/.test(cell)) return `<c r="${place}"${style}><v>${cell}</v></c>`;
			return `<c r="${place}"${style} t="inlineStr"><is><t xml:space="preserve">${encode(cell)}</t></is></c>`;
		});
		return `<row r="${r + 1}">${written.join('')}</row>`;
	});
	const columns = widths.map(
		(width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`
	);
	return {
		'[Content_Types].xml': `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${KIND}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${KIND}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${KIND}.styles+xml"/></Types>`,
		'_rels/.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${LINKS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
		'xl/workbook.xml': `${XML}<workbook xmlns="${SHEET}" xmlns:r="${LINKS}"><sheets><sheet name="Fuiz" sheetId="1" r:id="rId1"/></sheets></workbook>`,
		'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${LINKS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${LINKS}/styles" Target="styles.xml"/></Relationships>`,
		'xl/styles.xml': `${XML}<styleSheet xmlns="${SHEET}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
		'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="${SHEET}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns.join('')}</cols><sheetData>${cells.join('')}</sheetData></worksheet>`
	};
}
