import { downloadBlob } from '$lib/files/download';
import { safeFileName } from '$lib/files/fileNames';
import * as m from '$lib/paraglide/messages.js';
import type { ReportBody } from '$lib/storage';
import { type ReportSheet, reportToCsv, responsesToCsv } from './reports';

/** Excel splits a sheet on commas only where numbers aren't written with them. */
function separator(): ',' | ';' {
	const decimal = new Intl.NumberFormat(navigator.language)
		.formatToParts(1.5)
		.find(({ type }) => type === 'decimal')?.value;
	return decimal === '.' ? ',' : ';';
}

const sheet = (): ReportSheet => ({
	separator: separator(),
	name: m.nickname(),
	team: m.team(),
	players: m.section_players(),
	total: m.total(),
	correct: m.correct()
});

function download(csv: string, title: string, kind: string) {
	// Without a byte order mark, Excel reads the names in the wrong alphabet
	const name = safeFileName(title.trim() || m.untitled());
	downloadBlob(['\uFEFF', csv], `${name} - ${safeFileName(kind)}.csv`, {
		type: 'text/csv;charset=utf-8'
	});
}

export function downloadResults(report: ReportBody) {
	download(reportToCsv(report, sheet()), report.title, m.results());
}

export function downloadResponses(report: ReportBody) {
	download(responsesToCsv(report, sheet()), report.title, m.responses());
}
