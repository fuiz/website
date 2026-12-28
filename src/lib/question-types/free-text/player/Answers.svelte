<script lang="ts">
	import TextBar from '$lib/game/TextBar.svelte';
	import ZoomableImage from '$lib/media/ZoomableImage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import type { FreeTextMode, Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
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

<PlayerLayout {name} {score}>
	{#snippet belowTopbar()}
		{#if showAnswers}
			<TextBar text={questionText} />
		{/if}
	{/snippet}
	<div class="stack">
		{#if media && showAnswers}
			<div class="media">
				<ZoomableImage {media} />
			</div>
		{/if}
		<form
			class="content"
			onsubmit={(event) => {
				event.preventDefault();
				submit();
			}}
		>
			{#each entries as _entry, index (index)}
				<div class="entry-row">
					<Textfield
						id="entry_{index}"
						placeholder={mode === 'WordCloud' ? m.one_word() : m.your_answer()}
						required={false}
						disabled={false}
						maxLength={maxEntryLength}
						bind:value={entries[index]}
					/>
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

			<FancyButton disabled={filled.length === 0} onclick={submit}>
				<div class="submit">{m.submit()}</div>
			</FancyButton>
		</form>
	</div>
</PlayerLayout>

<style>
	.stack {
		height: 100%;
		display: flex;
		flex-direction: column;
	}

	/* Up to 30dvh; gives up height before the answers are squeezed, down to 20dvh. */
	.media {
		flex: 0 1 30dvh;
		min-height: 20dvh;
	}

	.content {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.6em;
		padding: 1.2em;
		overflow-y: auto;
	}

	.entry-row {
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
