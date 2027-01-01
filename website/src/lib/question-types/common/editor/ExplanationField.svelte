<script lang="ts">
	import { tick } from 'svelte';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Bulb from '~icons/ui/bulb';

	let {
		value = $bindable()
	}: {
		/** Why the right answer is right */
		value: string | null | undefined;
	} = $props();

	let root = $state<HTMLElement>();
	/** Most questions have none, so the field is only there once it is asked for. */
	let writing = $state(false);

	async function write() {
		writing = true;
		await tick();
		root?.querySelector('textarea')?.focus();
	}
</script>

<div
	class="explanation"
	bind:this={root}
	onfocusout={({ target }) => {
		// The button loses the focus too, as the field takes its place
		if (target instanceof HTMLTextAreaElement) writing = false;
	}}
>
	{#if writing || value}
		<SectionLabel as="label" for="explanation">{m.explanation()}</SectionLabel>
		<Textarea
			bind:value={() => value ?? '', (text) => (value = text || undefined)}
			placeholder={m.shown_with_results()}
			id="explanation"
			rich="lines"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.maxExplanationLength}
		/>
	{:else}
		<button type="button" onclick={write}>
			<Bulb height="1.1em" width="1.1em" />
			{m.add_explanation()}
		</button>
	{/if}
</div>

<style>
	.explanation {
		--field-weight: normal;
		display: flex;
		flex-direction: column;
	}

	/* Not one of the answers' buttons, which it would look like with a fill of its own */
	button {
		appearance: none;
		align-self: center;
		display: flex;
		align-items: center;
		gap: 0.35em;
		padding: 0.4em 0.7em;
		border: 0;
		border-radius: 0.7em;
		background: none;
		color: var(--on-surface-variant);
		font: inherit;
		font-size: 0.9em;
		cursor: pointer;
	}

	button:hover {
		color: var(--on-surface);
	}
</style>
