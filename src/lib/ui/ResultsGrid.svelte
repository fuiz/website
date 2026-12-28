<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import { type PlayerRow, scoreLevel } from '$lib/reports';

	let {
		rows,
		maxima,
		questionTitles,
		scored
	}: {
		rows: PlayerRow[];
		maxima: number[];
		questionTitles: string[];
		/** Which questions could earn points; the others are left out of the count. */
		scored: boolean[];
	} = $props();

	let width = $state(0);
	let box = $state<HTMLElement>();

	// A square and its gap for each question, beside room for a name and the totals. With more
	// questions than fit, the squares get lines of their own below the name.
	let stacked = $derived.by(() => {
		if (!box || width === 0) return false;
		const em = parseFloat(getComputedStyle(box).fontSize);
		return width < (13.5 + 1.25 * questionTitles.length) * em;
	});
</script>

{#snippet who(row: PlayerRow, rank: number)}
	<span class="who">
		<span class="rank">{rank + 1}</span>
		<span class="name" title={row.name}>{row.name}</span>
	</span>
{/snippet}

{#snippet cells(row: PlayerRow)}
	{#each questionTitles as title, index (index)}
		{@const score = row.scores.at(index) ?? 0}
		<span
			class="cell"
			class:unscored={!scored[index]}
			data-level={scoreLevel(score, maxima.at(index) ?? 0)}
			title="{row.name} — {index + 1}. {title}: {scored[index]
				? `${score} ${m.points()}`
				: m.points_none()}"
		></span>
	{/each}
{/snippet}

{#snippet results(row: PlayerRow)}
	<span class="fraction" title={m.correct()}>
		{row.correctCount}/{scored.filter(Boolean).length}
	</span>
	<span class="total" title={m.points()}>{row.total.toLocaleString(getLocale())}</span>
{/snippet}

<div class="results" bind:clientWidth={width} bind:this={box}>
	{#if stacked}
		<ol class="stack">
			{#each rows as row, rank (row.name)}
				<li>
					<div class="line">
						{@render who(row, rank)}
						{@render results(row)}
					</div>
					<div class="cells">{@render cells(row)}</div>
				</li>
			{/each}
		</ol>
	{:else}
		<div class="grid" style:--columns={questionTitles.length}>
			<span class="corner"></span>
			{#each questionTitles as title, index (index)}
				<span class="head" title="{index + 1}. {title}">{index + 1}</span>
			{/each}
			<span class="head"></span>
			<span class="head"></span>

			{#each rows as row, rank (row.name)}
				{@render who(row, rank)}
				{@render cells(row)}
				{@render results(row)}
			{/each}
		</div>
	{/if}
</div>

<style>
	/* The layout follows this box's width, so a wide layout mustn't widen the box. */
	.results {
		contain: inline-size;
	}

	.stack {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.7em;
	}

	.line {
		display: flex;
		align-items: baseline;
		margin-bottom: 0.2em;
	}

	.line .who {
		flex: 1;
	}

	.cells {
		display: grid;
		grid-template-columns: repeat(auto-fill, 1.1em);
		gap: 0.15em;
	}

	.grid {
		display: grid;
		grid-template-columns:
			minmax(6em, max-content)
			repeat(var(--columns), 1.1em)
			auto
			auto;
		gap: 0.15em;
		align-items: center;
		/* Content width only. Stretching to 100% makes the trailing `auto` columns soak up
		   the slack, stranding the totals at the far edge with a gap of nothing. */
		width: max-content;
		max-width: 100%;
	}

	/*
	 * No opaque backdrop, so the page's own background shows through instead of a cream
	 * patch sitting on it, and therefore no `position: sticky` either: pinning this column
	 * only works if something hides the cells sliding underneath it.
	 */
	.who {
		display: flex;
		align-items: baseline;
		gap: 0.4em;
		padding-inline-end: 0.5em;
		font-size: 0.75em;
		min-width: 0;
	}

	.rank {
		min-width: 1.5em;
		opacity: 0.5;
		font-variant-numeric: tabular-nums;
	}

	.name {
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.head {
		font-size: 0.6em;
		text-align: center;
		opacity: 0.6;
		font-variant-numeric: tabular-nums;
	}

	.cell {
		height: 1.1em;
		border-radius: 0.15em;
		background: color-mix(in srgb, var(--on-surface) 12%, transparent);
	}

	/* Nothing to win here, so not the same as an empty score. */
	.cell.unscored {
		background: none;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--on-surface) 15%, transparent);
	}

	.cell[data-level='1'] {
		background: color-mix(in srgb, var(--correct) 35%, var(--surface));
	}

	.cell[data-level='2'] {
		background: color-mix(in srgb, var(--correct) 65%, var(--surface));
	}

	.cell[data-level='3'] {
		background: var(--correct);
	}

	.fraction,
	.total {
		font-size: 0.75em;
		font-variant-numeric: tabular-nums;
		text-align: end;
		white-space: nowrap;
	}

	.fraction {
		padding-inline-start: 0.6em;
		opacity: 0.7;
	}

	.total {
		padding-inline-start: 0.5em;
		font-weight: 700;
	}
</style>
