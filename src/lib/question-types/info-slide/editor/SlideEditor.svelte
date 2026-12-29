<script lang="ts">
	import { limits } from '$lib/clientOnly';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import SlideEditorLayout from '$lib/question-types/editor/SlideEditorLayout.svelte';
	import type { InfoSlide } from '$lib/types';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';

	let {
		slide = $bindable()
	}: {
		slide: InfoSlide;
	} = $props();
</script>

<SlideEditorLayout>
	{#snippet media()}
		<MediaChooser bind:media={slide.media} />
	{/snippet}
	{#snippet title()}
		<Textarea
			bind:value={slide.title}
			placeholder={m.slide_heading()}
			id="question_title"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.infoSlide.maxTitleLength}
		/>
	{/snippet}

	<div class="editor">
		<label class="field">
			<SectionLabel as="span">{m.slide_body()}</SectionLabel>
			<textarea
				id="info_body"
				dir="auto"
				placeholder={m.slide_body_placeholder()}
				maxlength={limits.fuiz.infoSlide.maxBodyLength}
				rows="5"
				bind:value={
					() => slide.body ?? '',
					(value: string) => (slide.body = value.length ? value : undefined)
				}
			></textarea>
		</label>
		<p class="hint">{m.info_slide_note()}</p>
	</div>
</SlideEditorLayout>

<style>
	.editor {
		width: 100%;
		max-width: 34em;
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		margin-bottom: 0.5em;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
	}

	textarea {
		font: inherit;
		color: inherit;
		background: none;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		padding: 0.5em 0.6em;
		/* As tall as its text, from the five lines it starts with. */
		field-sizing: content;
		min-height: 5lh;
		resize: vertical;
		width: 100%;
		box-sizing: border-box;
	}

	textarea:focus {
		outline: none;
		border-color: var(--primary);
	}

	.hint {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
		opacity: 0.7;
	}
</style>
