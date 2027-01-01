<script lang="ts">
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import SlideEditorLayout from '$lib/question-types/common/editor/SlideEditorLayout.svelte';
	import Marked from '$lib/text/Marked.svelte';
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
			centered
			rich="lines"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.infoSlide.maxTitleLength}
		/>
	{/snippet}

	<div class="editor">
		<label class="field">
			<SectionLabel as="span">{m.slide_body()}</SectionLabel>
			<Marked text={slide.body ?? ''} padding="calc(0.5em + 2px) calc(0.7em + 2px)" isTop>
			<textarea
				id="info_body"
				data-rich="lines"
				class="text-box"
				dir="auto"
				placeholder={m.slide_body_placeholder()}
				maxlength={limits.fuiz.infoSlide.maxBodyLength}
				rows="5"
				bind:value={
					() => slide.body ?? '',
					(value: string) => (slide.body = value.length ? value : undefined)
				}
			></textarea>
			</Marked>
		</label>
		<p class="hint">{m.info_slide_note()}</p>
	</div>
</SlideEditorLayout>

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
	}

	textarea {
		font: inherit;
		padding: 0.5em 0.7em;
		/* As tall as its text, from the five lines it starts with. */
		field-sizing: content;
		min-height: 5lh;
		resize: vertical;
		width: 100%;
	}

	.hint {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
		opacity: 0.7;
	}
</style>
