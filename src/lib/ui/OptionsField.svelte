<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import SectionLabel from './SectionLabel.svelte';
	import SelectMenu from './SelectMenu.svelte';
	import SelectOption from './SelectOption.svelte';
	import SelectTrigger from './SelectTrigger.svelte';

	let {
		id,
		label,
		options,
		selected = $bindable(),
		map,
		leading,
		help
	}: {
		id: string;
		label: string;
		options: readonly T[];
		selected: T | undefined;
		map: (value: T) => string;
		leading?: Snippet;
		/** A HelpTip, right after the label */
		help?: Snippet;
	} = $props();

	/** A choice left out of a fuiz means the same as `null`, no limit, where that is an option */
	const current = $derived(
		selected === undefined ? options.find((option) => option === null) : selected
	);

	let menu = $state<SelectMenu>();
</script>

{const value = $derived(current === undefined ? '' : map(current))}
{#if help}
	<!-- The label is outside of the button here, as one button can't be in another -->
	<div class="helped">
		<div class="label"><SectionLabel as="span">{label}</SectionLabel>{@render help()}</div>
		<SelectTrigger ariaLabel="{label}: {value}" {value} {leading} popovertarget={id} />
	</div>
{:else}
	<SelectTrigger caption={label} {value} {leading} popovertarget={id} />
{/if}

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

<style>
	.helped {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
		min-width: 0;
	}

	/* No taller than a label without the mark */
	.label {
		display: flex;
		align-items: center;
		gap: 0.1em;
	}

	.label :global(.mark) {
		margin-block: -0.4em;
		font-size: 0.85em;
	}
</style>
