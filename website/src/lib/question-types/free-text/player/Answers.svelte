<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import { draftTexts, keepDraft } from '$lib/question-types/player/draft';
	import EntryList from '$lib/question-types/player/EntryList.svelte';
	import type { FreeTextMode, Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';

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
		media: Media | null | undefined;
		mode: FreeTextMode;
		maxEntries: number;
		maxEntryLength: number;
		showAnswers: boolean;
		onanswer: (entries: string[]) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('FreeText', questionText);
	// svelte-ignore state_referenced_locally
	let entries = $state<string[]>(draftTexts(draft.read(), maxEntries) ?? ['']);
	$effect(() => draft.write(entries));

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
	<EntryList
		bind:entries
		placeholder={mode === 'WordCloud' ? m.one_word() : m.your_answer()}
		max={maxEntries}
		maxLength={maxEntryLength}
		multiline={mode === 'OpenEnded'}
	/>
	{#snippet footer()}
		<FancyButton type="submit" disabled={filled.length === 0}>
			<span class="submit">{m.submit()}</span>
		</FancyButton>
	{/snippet}
</AnswerStage>

<style>
	.submit {
		display: block;
		padding: 0.2em 0.6em;
	}
</style>
