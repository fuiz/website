<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getImageInfo } from '$lib/media/imageInfo';
	import Formatted from '$lib/text/Formatted.svelte';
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

<div class="layout">
	{#if warning}
		<span class="badge" title={warning}>
			<span aria-hidden="true">!</span>
			<span class="sr-only">{warning}</span>
		</span>
	{/if}
	<div class={['head', { 'with-badge': warning !== undefined && !imageInfo }]}>
		<div class="title" dir="auto"><Formatted text={title || '...'} compact /></div>
		{#if imageInfo}
			<img src={imageInfo.src} alt={imageInfo.alt} />
		{/if}
	</div>
	<!-- A picture of the answers: the name of the kind of question says as much -->
	<div class="answers" aria-hidden="true">{@render children?.()}</div>
</div>

<style>
	.layout {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.2em;
		box-sizing: border-box;
		height: 100%;
		padding: 0.25em;
	}

	.head {
		display: flex;
		align-items: flex-start;
		gap: 0.3em;
		padding: 0.1em 0.2em 0;
	}

	/* keeps the title clear of the badge */
	.with-badge {
		padding-inline-end: 1.1em;
	}

	.title {
		flex: 1;
		min-width: 0;
		text-align: start;
		font-size: 0.8em;
		line-height: 1.25;
		overflow: hidden;
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}

	img {
		display: block;
		flex-shrink: 0;
		width: 2.6em;
		height: 2em;
		object-fit: cover;
		border-radius: 0.25em;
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

	/* Only its number is seen there, and whether something is wrong */
	@media only screen and (max-width: 900px) {
		.layout {
			position: absolute;
			inset: 0;
		}

		.head,
		.answers {
			opacity: 0;
		}

		.badge {
			top: 2px;
			inset-inline-end: 2px;
		}
	}
</style>
