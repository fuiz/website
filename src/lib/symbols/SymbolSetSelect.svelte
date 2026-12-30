<script lang="ts">
	import { fade } from 'svelte/transition';
	import * as m from '$lib/paraglide/messages.js';
	import SelectMenu from '$lib/ui/SelectMenu.svelte';
	import SelectOption from '$lib/ui/SelectOption.svelte';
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

	let menu = $state<SelectMenu>();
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
		/>
	</div>
	<div class="chosen" aria-hidden="true">
		{@render tiles(symbolSets[value].symbols)}
	</div>
</div>

<SelectMenu bind:this={menu} {id} label={m.symbols()} align="end" wide>
	{#each names as name (name)}
		{const set = $derived(symbolSets[name])}
		<SelectOption
			selected={name === value}
			onclick={() => {
				value = name;
				menu?.close();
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
		</SelectOption>
	{/each}
</SelectMenu>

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

	/* The same width in every row, so the symbols line up; less on a narrow phone. Not a
	   subgrid: Chromium 159 crashes when a menu with one fades out. */
	.set {
		flex: none;
		margin-inline-start: auto;
		padding-inline-start: 0.5em;
		width: min(11.85em, 40vw);
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 0.15em;
	}
</style>
