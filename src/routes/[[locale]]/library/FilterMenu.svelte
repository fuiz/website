<script lang="ts" generics="T extends string">
	import type { Snippet } from 'svelte';
	import SelectMenu from '$lib/ui/SelectMenu.svelte';
	import SelectOption from '$lib/ui/SelectOption.svelte';
	import SelectTrigger from '$lib/ui/SelectTrigger.svelte';

	/** A filter above the library results that opens its options below it */
	let {
		id,
		name,
		label,
		active = false,
		options,
		map,
		selected,
		ontoggle,
		onclose,
		above
	}: {
		id: string;
		/** What the filter is about, for screen readers: the label can be just the picked value */
		name: string;
		label: string;
		/** The filter narrows the results */
		active?: boolean;
		options: readonly T[];
		map: (option: T) => string;
		selected: readonly T[];
		ontoggle: (option: T) => void;
		onclose?: () => void;
		/** Goes before the options, such as a search through them */
		above?: Snippet;
	} = $props();
</script>

<span class="filter">
	<SelectTrigger
		value={label}
		ariaLabel={label.startsWith(name) ? undefined : `${name}: ${label}`}
		{active}
		popovertarget={id}
	/>
</span>

<SelectMenu {id} label={name} wide {onclose}>
	{@render above?.()}
	<div
		class={['options', { some: options.length > 8, many: options.length > 16 }]}
		style:--half={Math.ceil(options.length / 2)}
		style:--third={Math.ceil(options.length / 3)}
	>
		{#each options as option (option)}
			<SelectOption
				multiple
				selected={selected.includes(option)}
				onclick={() => ontoggle(option)}
			>
				{map(option)}
			</SelectOption>
		{/each}
	</div>
</SelectMenu>

<style>
	.filter {
		--select-wrap: nowrap;
		display: flex;
		max-width: min(16em, 100vw - var(--safe-x) - 2.5em);
	}

	/* Many of them go in columns, each read from the top down, as far as there is room */
	@media (min-width: 40em) {
		.some {
			display: grid;
			grid-auto-flow: column;
			grid-template-rows: repeat(var(--half), auto);
			column-gap: 0.6em;
		}
	}

	@media (min-width: 56em) {
		.many {
			grid-template-rows: repeat(var(--third), auto);
		}
	}
</style>
