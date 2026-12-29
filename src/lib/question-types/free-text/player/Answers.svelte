<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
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
	<EntryList
		bind:entries
		placeholder={mode === 'WordCloud' ? m.one_word() : m.your_answer()}
		max={maxEntries}
		maxLength={maxEntryLength}
		multiline={mode === 'OpenEnded'}
	/>
	<FancyButton disabled={filled.length === 0}>
		<div class="submit">{m.submit()}</div>
	</FancyButton>
</AnswerStage>

<style>
	.submit {
		padding: 0.2em 0.6em;
	}
</style>
