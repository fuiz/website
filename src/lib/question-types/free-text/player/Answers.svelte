<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import type { FreeTextMode, Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import Add from '~icons/material-symbols/add';
	import DeleteOutline from '~icons/material-symbols/delete-outline';

	let {
		questionText,
		name,
		score,
		media,
		mode,
		maxEntries,
		maxEntryLength,
		showAnswers,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		media: Media | undefined;
		mode: FreeTextMode;
		maxEntries: number;
		maxEntryLength: number;
		showAnswers: boolean;
		onanswer: (entries: string[]) => void;
	} = $props();

	let entries = $state<string[]>(['']);

	let filled = $derived(entries.map((entry) => entry.trim()).filter((entry) => entry.length > 0));

	function submit() {
		if (filled.length === 0) return;
		onanswer(filled);
	}
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	media={showAnswers ? media : undefined}
	onsubmit={submit}
>
	{#each entries as _entry, index (index)}
		<div class="entry-row">
			{#if mode === 'WordCloud'}
				<Textfield
					id="entry_{index}"
					placeholder={m.one_word()}
					required={false}
					disabled={false}
					maxLength={maxEntryLength}
					bind:value={entries[index]}
				/>
			{:else}
				<!-- Grows with what is written, so a longer answer can be read back whole. -->
				<Textarea
					id="entry_{index}"
					placeholder={m.your_answer()}
					required={false}
					disabled={false}
					maxHeight="8em"
					maxLength={maxEntryLength}
					submitOnEnter
					bind:value={entries[index]}
				/>
			{/if}
			{#if entries.length > 1}
				<IconButton
					alt={m.delete_answer()}
					onclick={() => (entries = entries.filter((_, i) => i !== index))}
				>
					<DeleteOutline height="1.25em" />
				</IconButton>
			{/if}
		</div>
	{/each}

	{#if entries.length < maxEntries}
		<QuietButton onclick={() => (entries = [...entries, ''])}>
			<Add height="1em" />
			{m.add_another()}
		</QuietButton>
	{/if}

	<FancyButton disabled={filled.length === 0}>
		<div class="submit">{m.submit()}</div>
	</FancyButton>
</AnswerStage>

<style>
	.entry-row {
		--field-weight: normal;
		display: flex;
		align-items: center;
		gap: 0.4em;
	}

	.entry-row > :global(div) {
		flex: 1;
		min-width: 0;
	}

	.submit {
		padding: 0.2em 0.6em;
	}
</style>
