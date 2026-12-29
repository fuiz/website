<script lang="ts">
	import { flushSync } from 'svelte';
	import MorePlaces from '$lib/game/MorePlaces.svelte';
	import { sharedPlaces } from '$lib/game/podium';
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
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

	/** The box's width in its own ems. */
	let room = $derived(
		!box || width === 0 ? undefined : width / parseFloat(getComputedStyle(box).fontSize)
	);

	// Beside room for a name and the totals, each question gets a square, narrower the more
	// questions there are. With too many even for that, the squares go below the name.
	let count = $derived(questionTitles.length);
	let stacked = $derived(room !== undefined && room < 13.5 + 0.8 * count);

	/** How wide a question's column comes out, in ems. */
	let column = $derived(room === undefined ? 1.25 : (stacked ? room : room - 13.5) / count);

	// Numbers of two digits need some room; without it, only every fifth is written.
	const numbered = (index: number) => column >= 0.95 || index === 0 || (index + 1) % 5 === 0;

	const outcomes = {
		correct: (score: number) => m.points_earned({ count: score, shown: formatNumber(score) }),
		wrong: () => m.wrong(),
		unanswered: () => m.no_answer()
	};

	/** Past this many players, the rest wait behind a button. */
	const SHOWN = 20;
	let open = $state(false);
	let more = $derived(rows.length > SHOWN + 2 ? rows.length - SHOWN : 0);
	let places = $derived(sharedPlaces(rows.map((row) => row.total)));
	/** On paper there is no button to press for the rest. */
	let printing = $state(false);
	let shown = $derived(more > 0 && !open && !printing ? rows.slice(0, SHOWN) : rows);
</script>

<!-- Drawn at once, as the page is printed the moment this returns -->
<svelte:window
	onbeforeprint={() => flushSync(() => (printing = true))}
	onafterprint={() => (printing = false)}
/>

{#snippet who(row: PlayerRow, index: number)}
	<span class="who" role={stacked ? undefined : 'rowheader'}>
		<span class="rank">{places[index] + 1}</span>
		<span class="name" dir="auto" title={row.name}>{row.name}</span>
	</span>
{/snippet}

{#snippet cells(row: PlayerRow)}
	{#each questionTitles as title, index (index)}
		{@const score = row.scores.at(index) ?? 0}
		<span
			class="cell"
			role={stacked ? 'img' : 'cell'}
			class:unscored={!scored[index]}
			class:wrong={scored[index] && row.outcomes[index] === 'wrong'}
			data-level={scoreLevel(score, maxima.at(index) ?? 0)}
			title="{row.name} — {index + 1}. {title}: {scored[index]
				? outcomes[row.outcomes[index]](score)
				: m.points_none()}"
		></span>
	{/each}
{/snippet}

{#snippet heads()}
	{#each questionTitles as title, index (index)}
		<span
			class="head"
			role={stacked ? undefined : 'columnheader'}
			aria-label={stacked ? undefined : `${index + 1}. ${title}`}
			title="{index + 1}. {title}">{numbered(index) ? index + 1 : ''}</span
		>
	{/each}
{/snippet}

{#snippet results(row: PlayerRow)}
	<span class="fraction" role={stacked ? undefined : 'cell'} title={m.correct()}>
		<span class="sr-only">{m.correct()}:</span>
		{row.correctCount}/{scored.filter(Boolean).length}
	</span>
	<span class="total" role={stacked ? undefined : 'cell'} title={m.points()}>{formatNumber(row.total)}</span>
{/snippet}

<div
	class="results"
	bind:clientWidth={width}
	bind:this={box}
	style:--columns={count}
	style:--gap={column < 0.75 ? '0.08em' : '0.15em'}
>
	{#if stacked}
		<div class="cells" aria-hidden="true">{@render heads()}</div>
		<ol class="stack">
			{#each shown as row, index (row.name)}
				<li>
					<div class="line">
						{@render who(row, index)}
						{@render results(row)}
					</div>
					<div class="cells">{@render cells(row)}</div>
				</li>
			{/each}
		</ol>
	{:else}
		<div class="grid" role="table" aria-label={m.scores()}>
			<div class="row" role="row">
				<span role="columnheader" aria-label={m.section_players()}></span>
				{@render heads()}
				<span class="head" role="columnheader" aria-label={m.correct()}></span>
				<span class="head" role="columnheader" aria-label={m.points()}></span>
			</div>

			{#each shown as row, index (row.name)}
				<div class="row" role="row">
					{@render who(row, index)}
					{@render cells(row)}
					{@render results(row)}
				</div>
			{/each}
		</div>
	{/if}
	{#if more > 0}
		<div class="more"><MorePlaces count={more} bind:open /></div>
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

	/* The question numbers, over the first player's squares and clear of their name. */
	.cells:has(> .head) {
		margin-bottom: 0.3em;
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
		grid-template-columns: repeat(var(--columns), minmax(0, 1.1em));
		gap: var(--gap);
	}

	.grid {
		display: grid;
		grid-template-columns:
			minmax(6em, max-content)
			repeat(var(--columns), minmax(0.6em, 1.1em))
			auto
			auto;
		gap: 0.15em var(--gap);
		align-items: center;
		/* Content width only. Stretching to 100% makes the trailing `auto` columns soak up
		   the slack, stranding the totals at the far edge with a gap of nothing. */
		width: max-content;
		max-width: 100%;
	}

	/* Only there for screen readers, which read the grid as a table. */
	.row {
		display: contents;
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
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}

	.name {
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		/* The same height whatever script the name is in. */
		line-height: 1.4;
	}

	.more {
		margin-top: 0.7em;
		font-size: 0.85em;
	}

	.head {
		font-size: 0.6em;
		display: flex;
		justify-content: center;
		white-space: nowrap;
		min-width: 0;
		opacity: 0.7;
		font-variant-numeric: tabular-nums;
	}

	.cell {
		height: 1.1em;
		border-radius: 0.15em;
		background: color-mix(in srgb, var(--on-surface) 12%, transparent);
	}

	/* A mark on the empty square, so that it isn't only the colour that tells them apart. */
	.cell.wrong {
		background-image: radial-gradient(
			ellipse closest-side,
			var(--incorrect) 48%,
			transparent 52%
		);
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

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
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

	/* The colours are what this says, so they stay when printed or in forced colors. */
	.cell {
		forced-color-adjust: none;
		print-color-adjust: exact;
	}

	@media print {
		.stack li {
			break-inside: avoid;
		}

		.more {
			display: none;
		}
	}
</style>
