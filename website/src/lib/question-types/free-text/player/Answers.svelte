<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/common/player/AnswerStage.svelte';
	import { draftTexts, keepDraft } from '$lib/question-types/common/player/draft';
	import EntryList from '$lib/question-types/common/player/EntryList.svelte';
	import type { AnswersProps } from '$lib/question-types/common/player/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let { name, score, questionText, media, showAnswers, task, onanswer }: AnswersProps<'FreeText'> =
		$props();

	let { mode, max_entries, max_entry_length } = $derived(task);

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('FreeText', questionText);
	// svelte-ignore state_referenced_locally
	let entries = $state<string[]>(draftTexts(draft.read(), max_entries) ?? ['']);
	$effect(() => draft.write(entries));

	let filled = $derived(entries.map((entry) => entry.trim()).filter((entry) => entry.length > 0));

	function submit() {
		if (filled.length === 0) return;
		onanswer({ Texts: filled });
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
		max={max_entries}
		maxLength={max_entry_length}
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
