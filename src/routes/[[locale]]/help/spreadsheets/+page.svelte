<script lang="ts">
	import { downloadSpreadsheetTemplate } from '$lib/clientOnly';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { templateRows } from '$lib/spreadsheet/template';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Download from '~icons/ui/download';

	const [header, row] = templateRows();
</script>

<HelpPage slug="spreadsheets" description="How to write questions in Excel or Google Sheets and import them into Fuiz.">
	<h2 id="fill-in-the-template">Fill in the template</h2>
	<p>Download the template and replace the question in it with yours. Write one question in each row.</p>
	<div class="get">
		<QuietButton onclick={() => downloadSpreadsheetTemplate('Fuiz')}>
			<Download height="1.2em" width="1.2em" aria-hidden="true" />
			{m.spreadsheet_template()}
		</QuietButton>
	</div>
	<div class="shown sheet" inert>
		<table>
			<thead>
				<tr>{#each header as name, i (i)}<th>{name}</th>{/each}</tr>
			</thead>
			<tbody>
				<tr>{#each row as cell, i (i)}<td>{cell}</td>{/each}</tr>
			</tbody>
		</table>
	</div>
	<p>
		In <b>{m.correct_answers_places()}</b>, write the numbers of the right answers. Write 1 for the
		first answer, or 1, 3 for the first and the third. The last column can stay empty.
	</p>
	<p>
		A row with one answer becomes a <b>{m.short_answer()}</b> question. A row with no answers becomes an
		<b>{m.open_ended()}</b> question.
	</p>

	<h2 id="import-the-spreadsheet">Import the spreadsheet</h2>
	<p>
		On <HelpLink to="/create">Your quizzes</HelpLink>, press <b>{m.open_file()}</b> and choose the file.
		Google Sheets can download a spreadsheet as an Excel or CSV file.
	</p>
	<p>
		Pictures in the spreadsheet are not imported. You can
		<HelpLink to="/help/pictures">add pictures</HelpLink> in the editor.
	</p>

	<h2 id="import-from-kahoot-quizizz-blooket-or-gimkit">
		Import from Kahoot, Quizizz, Blooket or Gimkit
	</h2>
	<p>
		Fuiz also reads the spreadsheet templates of Kahoot, Quizizz, Blooket and Gimkit. Import them the
		same way.
	</p>
</HelpPage>

<style>
	.get {
		width: fit-content;
	}

	.shown.sheet {
		padding: 0;
		overflow: hidden;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.72em;
		line-height: 1.3;
	}

	th,
	td {
		padding: 0.6em;
		border-inline-start: 1px solid var(--outline);
		text-align: start;
		vertical-align: top;
	}

	:is(th, td):first-child {
		border-inline-start: none;
	}

	td {
		border-top: 1px solid var(--outline);
	}

	/* On its side where it is too wide, with the names of the columns before what is in them */
	@media (width <= 43.75rem) {
		table {
			display: grid;
			grid-template: repeat(8, auto) / auto minmax(0, 1fr);
			font-size: 0.8em;
		}

		thead,
		tbody {
			display: contents;
		}

		tr {
			display: grid;
			grid-row: 1 / -1;
			grid-template-rows: subgrid;
		}

		:is(th, td) + :is(th, td) {
			border-top: 1px solid var(--outline);
		}

		:is(th, td):first-child {
			border-top: none;
		}

		th {
			border-inline-start: none;
		}

		td,
		td:first-child {
			border-inline-start: 1px solid var(--outline);
		}
	}
</style>
