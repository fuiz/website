<script lang="ts">
	import { fade } from 'svelte/transition';
	import * as m from '$lib/paraglide/messages.js';
	import SelectTrigger from '$lib/ui/SelectTrigger.svelte';
	import CategoryOutline from '~icons/ui/shapes';
	import { type AnswerSymbol, type SymbolSetName, symbolSets } from './index';

	/**
	 * Chooses the symbols a game uses. The chosen set is shown below in the
	 * answer colours, and the menu shows every set.
	 */
	let {
		value = $bindable(),
		id
	}: {
		value: SymbolSetName;
		id: string;
	} = $props();

	const names = Object.keys(symbolSets) as SymbolSetName[];

	let popoverEl = $state<HTMLElement>();
</script>

{#snippet tiles(symbols: readonly AnswerSymbol[])}
	{#each symbols as symbol, index (index)}
		<span class="tile" style:background="var(--btn-bg-{index})">
			{#key symbol}
				<span class="symbol" transition:fade={{ duration: 150 }}>
					<symbol.icon height="100%" width="100%" />
				</span>
			{/key}
		</span>
	{/each}
{/snippet}

<div class="field">
	<div class="row">
		<div class="label">
			<CategoryOutline height="1.2em" width="1.2em" />
			{m.symbols()}
		</div>
		<SelectTrigger
			value={symbolSets[value].name()}
			ariaLabel="{m.symbols()}: {symbolSets[value].name()}"
			popovertarget={id}
			anchorName={id}
		/>
	</div>
	<div class="chosen" aria-hidden="true">
		{@render tiles(symbolSets[value].symbols)}
	</div>
</div>

<div {id} bind:this={popoverEl} popover="auto" class="popover" style:position-anchor="--{id}">
	{#each names as name (name)}
		{const set = $derived(symbolSets[name])}
		<button
			type="button"
			class={['option', { current: name === value }]}
			aria-pressed={name === value}
			onclick={() => {
				value = name;
				popoverEl?.hidePopover();
			}}
		>
			{set.name()}
			<span class="set" aria-hidden="true">
				{#if name === value}
					{@render tiles(set.symbols)}
				{:else}
					{#each set.symbols as symbol, index (index)}
						<span class="tile plain"><symbol.icon height="100%" width="100%" /></span>
					{/each}
				{/if}
			</span>
		</button>
	{/each}
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8em;
	}

	.label {
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	/* Only the words give way when the row is short of room. */
	.label :global(svg) {
		flex: none;
	}

	.chosen {
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 0.3em;
	}

	.tile {
		display: grid;
		align-items: center;
		aspect-ratio: 1;
		box-sizing: border-box;
		padding: 16%;
		border-radius: 0.35em;
		color: white;
	}

	/* The old one and the new share a place while one fades into the other */
	.symbol {
		display: flex;
		grid-area: 1 / 1;
		min-width: 0;
	}

	/* As tall as it is wide. Safari takes a height in percent from the wrong box here. */
	.tile :global(svg) {
		height: auto;
	}

	.plain {
		color: var(--on-surface-variant);
	}

	.popover {
		flex-direction: column;
		gap: 0.1em;
		position: fixed;
		position-area: bottom span-left;
		position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
		inset: unset;
		margin: 0.3em 0;
		padding: 0.3em;
		box-sizing: border-box;
		max-width: calc(100vw - var(--safe-x) - 1em);
		background: var(--surface-container-high);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 0.7em;
		color: inherit;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	/* Only what shows it is said here: the rest holds while it closes too */
	.popover:popover-open {
		display: flex;
	}

	.popover:dir(rtl) {
		position-area: bottom span-right;
	}

	/* Neither side of the button has room for it on a phone, so it goes as far to one side as
	   it must, but not up to the edge of the screen. */
	@media (max-width: 30em) {
		.popover,
		.popover:dir(rtl) {
			position-area: bottom span-all;
			position-try-fallbacks: flip-block;
			inset-inline: 0.5em;
		}
	}

	.popover::backdrop {
		background: transparent;
	}

	.option {
		appearance: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1em;
		font: inherit;
		color: inherit;
		text-align: start;
		background: none;
		border: 1px solid transparent;
		border-radius: 0.4em;
		padding: 0.35em 0.55em;
		cursor: pointer;
		transition: background-color var(--quick) var(--ease-out);
	}

	.option:hover {
		background: var(--hover);
	}

	.option.current {
		background: var(--selected);
		font-weight: 700;
	}

	/* The same width in every row, so the symbols line up; less on a narrow phone. Not a
	   subgrid: Chromium 159 crashes when a menu with one fades out. */
	.set {
		flex: none;
		width: min(11.85em, 40vw);
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 0.15em;
	}
</style>
