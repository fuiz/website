<script lang="ts">
	import { tick } from 'svelte';
	import * as m from '$lib/paraglide/messages.js';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import Add from '~icons/material-symbols/add';
	import DeleteOutline from '~icons/material-symbols/delete-outline';
	import { ignoreDoubleTaps } from './earlyTaps';

	/** The fields for an answer of one or more entries, with buttons to add and remove some. */
	let {
		entries = $bindable(),
		placeholder,
		max,
		maxLength,
		multiline = false
	}: {
		entries: string[];
		placeholder: string;
		/** How many entries a player may send. */
		max: number;
		maxLength: number;
		/** Whether a field grows with what is written, so a longer answer can be read back whole. */
		multiline?: boolean;
	} = $props();

	let list = $state<HTMLElement>();

	async function add() {
		entries = [...entries, ''];
		await tick();
		list?.querySelector<HTMLElement>('.row:last-of-type :is(input, textarea)')?.focus();
	}

	/** Moves the focus to the next button there is, as the one that was pressed is gone. */
	async function remove(index: number) {
		entries = entries.filter((_, i) => i !== index);
		await tick();
		const buttons = list?.querySelectorAll('button') ?? [];
		buttons[Math.min(index, buttons.length - 1)]?.focus();
	}
</script>

<div class="list" data-keep="mine" bind:this={list} {@attach ignoreDoubleTaps}>
	{#each entries as entry, index (index)}
		<div class="row">
			<div class="field">
				{#if multiline}
					<Textarea
						id="entry_{index}"
						{placeholder}
						required={false}
						disabled={false}
						maxHeight="12em"
						{maxLength}
						submitOnEnter
						bind:value={entries[index]}
					/>
				{:else}
					<Textfield
						id="entry_{index}"
						{placeholder}
						required={false}
						disabled={false}
						{maxLength}
						enterkeyhint="send"
						bind:value={entries[index]}
					/>
				{/if}
				{#if entry.length >= maxLength * 0.8}
					<!-- Typing just stops at the limit, which would look broken unexplained. -->
					<span class="count" dir="ltr">{entry.length}/{maxLength}</span>
				{/if}
			</div>
			{#if entries.length > 1}
				<IconButton
					alt="{m.delete_answer()}: {entry.trim() || index + 1}"
					onclick={() => remove(index)}
				>
					<DeleteOutline height="1.25em" />
				</IconButton>
			{/if}
		</div>
	{/each}

	{#if entries.length < max}
		<QuietButton onclick={add}>
			<Add height="1em" />
			{m.add_another()}
		</QuietButton>
	{/if}
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		gap: 0.7em;
	}

	.row {
		--field-weight: normal;
		--icon-pad: 0.3em;
		display: flex;
		align-items: center;
		gap: 0.2em;
	}

	.field {
		position: relative;
		flex: 1;
		min-width: 0;
	}

	/* On the field's border, across from its name. */
	.count {
		position: absolute;
		bottom: 0;
		inset-inline-end: 1em;
		transform: translateY(50%);
		padding: 0 0.4em;
		background: var(--surface);
		font-size: 0.75em;
		line-height: 1;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}
</style>
