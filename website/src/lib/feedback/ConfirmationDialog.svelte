<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import RegularCheckbox from '$lib/ui/regular-checkbox.svelte';
	import Modal from './Modal.svelte';

	let {
		title,
		message,
		cancelText = m.cancel(),
		choices,
		checklist = []
	}: {
		title: string;
		message: string;
		cancelText?: string;
		/** The ways to go on, of which there is mostly one */
		choices: { text: string; onchoose: () => void }[];
		checklist?: string[];
	} = $props();

	const id = $props.id();

	let checked = $state<boolean[]>([]);

	let allChecked = $derived(checked.every(Boolean));

	let modal = $state<Modal>();

	/**
	 * Opens the dialog
	 */
	export function open() {
		checked = checklist.map(() => false);
		modal?.open();
	}

	/**
	 * Closes the dialog
	 */
	export function close() {
		modal?.close();
	}
</script>

{#snippet cancel()}
	<div class="action">
		<FancyButton type="button" palette="ghost" onclick={close}>
			<span class="action-label">
				{cancelText}
			</span>
		</FancyButton>
	</div>
{/snippet}

<Modal bind:this={modal} labelledby="{id}-title">
	<h2 class="title" id="{id}-title">
		{title}
	</h2>
	{#if message.length > 0}
		<p class="message">
			{message}
		</p>
	{/if}
	{#if checklist.length > 0}
		<div class="checklist">
			{#each checklist as item, i (i)}
				<button
					class="checklist-item"
					type="button"
					role="checkbox"
					aria-checked={checked[i]}
					onclick={() => (checked[i] = !checked[i])}>
					<RegularCheckbox checked={checked[i]} />
					<span>{item}</span>
				</button>
			{/each}
		</div>
	{/if}
	<div class="actions">
		{#if choices.length === 1}{@render cancel()}{/if}
		{#each choices as { text, onchoose } (text)}
			<div class="action">
				<FancyButton
					type="button"
					onclick={() => {
						modal?.close();
						onchoose();
					}}
					disabled={!allChecked}
				>
					<span class="action-label">
						{text}
					</span>
				</FancyButton>
			</div>
		{/each}
		{#if choices.length > 1}
			<div class="under">{@render cancel()}</div>
		{/if}
	</div>
</Modal>

<style>
	.title {
		font-family: var(--alternative-font);
		margin: 0 0 0.5em 0;
		font-size: 1.25em;
		/* The room above it is the dialog's own, as at the sides */
		text-box: trim-start cap alphabetic;
	}

	.message {
		margin: 0 0 1em 0;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}

	.checklist {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		margin: 0 0 1em 0;
	}

	.checklist-item {
		display: flex;
		align-items: flex-start;
		gap: 0.5em;
		cursor: pointer;
		line-height: 1.4;
		background: none;
		border: none;
		padding: 0;
		font: inherit;
		color: inherit;
		text-align: start;
	}

	.actions {
		display: flex;
		gap: 0.5em;
		justify-content: flex-end;
		flex-wrap: wrap;
	}

	.action {
		flex: 1;
	}

	.under {
		flex-basis: 100%;
	}

	.action-label {
		display: block;
		padding: 0.25em 1em;
		white-space: nowrap;
	}
</style>
