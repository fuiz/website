<script lang="ts">
	import type { Snippet } from 'svelte';
	import VerticalSplit from '$lib/game/VerticalSplit.svelte';
	import { getImageInfo } from '$lib/media/imageInfo';
	import type { Media } from '$lib/types';

	let {
		title,
		media,
		warning,
		children
	}: {
		title: string;
		media?: Media;
		/** What is wrong with the slide, shown as a badge in the corner */
		warning?: string;
		children?: Snippet;
	} = $props();

	let imageInfo = $derived(media ? getImageInfo(media) : undefined);
</script>

<div class="thumb">
	{#if warning}
		<span class="badge" title={warning}>
			<span aria-hidden="true">!</span>
			<span class="sr-only">{warning}</span>
		</span>
	{/if}
	<div class="title" dir="auto" class:with-badge={warning !== undefined}>{title || '...'}</div>
	<VerticalSplit>
		{#snippet top()}
			{#if imageInfo}
				<div class="media">
					<img src={imageInfo.src} alt={imageInfo.alt} />
				</div>
			{/if}
		{/snippet}
		{#snippet bottom()}
			<!-- A picture of the answers: the name of the kind of question says as much -->
			<div class="answers" aria-hidden="true">{@render children?.()}</div>
		{/snippet}
	</VerticalSplit>
</div>

<style>
	.thumb {
		position: relative;
		display: flex;
		gap: 0.2em;
		height: 100%;
		overflow: hidden;
		flex-direction: column;
		justify-content: space-between;
	}

	.title {
		padding: 0.2em;
		box-sizing: border-box;
		text-align: center;
		font-size: 0.8em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* keeps the title clear of the badge, centered all the same */
	.title.with-badge {
		padding-inline: 1.6em;
	}

	/* A Material 3 large badge: 16px, fully rounded, error fill with an on-error label */
	.badge {
		position: absolute;
		top: 4px;
		inset-inline-end: 4px;
		z-index: 1;
		display: grid;
		place-items: center;
		box-sizing: border-box;
		min-width: 16px;
		height: 16px;
		padding-inline: 4px;
		border-radius: 999px;
		background: var(--danger);
		color: var(--surface);
		font-size: 11px;
		font-weight: 700;
		line-height: 1;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* adds no box of its own */
	.answers {
		display: contents;
	}

	.media {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		padding-inline: 0.4em;
		box-sizing: border-box;
		overflow: hidden;
	}

	.media img {
		display: block;
		max-width: 100%;
		max-height: 100%;
		width: auto;
		height: auto;
		border-radius: 0.25em;
	}
</style>
