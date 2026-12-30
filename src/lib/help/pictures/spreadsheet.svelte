<script lang="ts">
	import { templateRows } from '$lib/spreadsheet/template';

	const [header, row] = templateRows();
</script>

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

<style>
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
