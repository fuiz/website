<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { FormEventHandler } from 'svelte/elements';
	import SwitchTrack from './SwitchTrack.svelte';

	let {
		checked = $bindable(),
		id,
		stuck = undefined,
		children,
		help,
		onchange
	}: {
		checked: boolean;
		id: string;
		stuck?: boolean;
		children?: Snippet;
		/** A HelpTip, right after the words */
		help?: Snippet;
		onchange?: (boolean: boolean) => void;
	} = $props();

	const onInput: FormEventHandler<HTMLInputElement> = (e) => {
		if (stuck === undefined) {
			/* @ts-expect-error target will be HTMLInputElement, the type system doesn't know */
			const target: HTMLInputElement | null = e?.target ?? null;
			checked = target?.checked ?? checked;
			onchange?.(checked);
		}
	};
</script>

<div class={['group', { helped: help !== undefined, disabled: stuck !== undefined }]}>
	<input
		{id}
		type="checkbox"
		role="switch"
		checked={stuck ?? checked}
		disabled={stuck !== undefined}
		oninput={onInput}
	/>
	<label for={id} id="{id}-label" class="text">{@render children?.()}</label>
	{@render help?.()}
	<SwitchTrack
		bind:checked={() => stuck ?? checked, (next) => (checked = next)}
		disabled={stuck !== undefined}
		labelledby="{id}-label"
		{onchange}
	/>
</div>

<style>
	.group {
		display: flex;
		align-items: center;
	}

	input {
		display: none;
	}

	.text {
		flex: 1;
		padding-inline-end: 0.5em;
		display: flex;
		align-items: center;
		gap: 0.5em;
	}

	/* Only the words give way when the row is short of room. */
	.text :global(svg) {
		flex: none;
	}

	/* The mark stands by the words, and the switch still at the end */
	.helped .text {
		flex: 0 1 auto;
		padding-inline-end: 0.25em;
	}

	/* No taller than a row without the mark, and not so near the switch that a finger gets both */
	.helped > :global(.mark) {
		margin-block: -0.3em;
		margin-inline-end: 0.5em;
	}

	.helped > :global(:last-child) {
		margin-inline-start: auto;
	}

	.group.disabled .text {
		opacity: 0.5;
	}
</style>
