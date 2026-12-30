<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import SelectMenu from './SelectMenu.svelte';
	import SelectOption from './SelectOption.svelte';
	import SelectTrigger from './SelectTrigger.svelte';

	let {
		id,
		label,
		options,
		selected = $bindable(),
		map,
		leading
	}: {
		id: string;
		label: string;
		options: readonly T[];
		selected: T | undefined;
		map: (value: T) => string;
		leading?: Snippet;
	} = $props();

	/** A choice left out of a fuiz means the same as `null`, no limit, where that is an option */
	const current = $derived(
		selected === undefined ? options.find((option) => option === null) : selected
	);

	let menu = $state<SelectMenu>();
</script>

<SelectTrigger
	caption={label}
	value={current === undefined ? '' : map(current)}
	{leading}
	popovertarget={id}
/>

<SelectMenu bind:this={menu} {id} {label}>
	{#each options as option, index (index)}
		<SelectOption
			selected={option === current}
			onclick={() => {
				selected = option;
				menu?.close();
			}}
		>
			{map(option)}
		</SelectOption>
	{/each}
</SelectMenu>
