<script lang="ts">
	import { resolve } from '$app/paths';
	import { dateFormatter } from '$lib/dates';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import type { Creation } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import { toSorted } from '$lib/util';
	import NoteAddOutline from '~icons/material-symbols/note-add-outline';

	let {
		creations,
		href
	}: {
		creations: Creation[];
		href: (id: number) => string;
	} = $props();

	let sorted = $derived(toSorted(creations, (a, b) => b.lastEdited - a.lastEdited));

	const sameYear: { month: 'short'; day: 'numeric' } = { month: 'short', day: 'numeric' };
	const diffYear: { year: 'numeric'; month: 'numeric'; day: 'numeric' } = {
		year: 'numeric',
		month: 'numeric',
		day: 'numeric'
	};

	function dateToString(date: Date): string {
		const now = new Date();
		return dateFormatter(now.getFullYear() === date.getFullYear() ? sameYear : diffYear).format(
			date
		);
	}
</script>

{#if sorted.length > 0}
	<div class="grid">
		{#each sorted as { id, title, lastEdited, slidesCount, media } (id)}
			<Card href={href(id)} padding="0" class="tile">
				<div class="media">
					<MediaContainer {media} fit="cover" />
				</div>
				<div class="info">
					<div class="title" dir="auto">{title}</div>
					<div class="desc">
						{dateToString(new Date(lastEdited))} · {m.slides_count({ count: slidesCount })}
					</div>
				</div>
			</Card>
		{/each}
	</div>
{:else}
	<a class="empty" href={resolve(localizeHref('/create'))}>
		<NoteAddOutline height="min(8vh, 24vw)" width="min(8vh, 24vw)" />
		<span>{m.start_blank()}</span>
	</a>
{/if}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(18ch, 100%), 1fr));
		grid-auto-rows: 1fr;
		gap: 0.5em;
		width: 100%;
	}

	.grid :global(.tile) {
		aspect-ratio: 6 / 5;
	}

	.media {
		flex: 1;
		min-height: 0;
		position: relative;
	}

	.info {
		padding: 0.3em 0.4em;
		font-size: 0.75em;
		word-wrap: break-word;
	}

	/* a long name leaves the picture its room */
	.title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}

	.desc {
		opacity: 0.7;
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
		width: 100%;
		padding: 2em 1em;
		box-sizing: border-box;
		font-family: var(--alternative-font);
		font-size: 1.1em;
		color: inherit;
		text-decoration: none;
		background: none;
		border: 2px dashed color-mix(in srgb, currentColor 30%, transparent);
		border-radius: 0.7em;
		opacity: 0.7;
		transition:
			opacity var(--quick) var(--ease-out),
			border-color var(--quick) var(--ease-out),
			background-color var(--quick) var(--ease-out);
	}

	.empty:where(:hover, :focus-visible) {
		opacity: 1;
		border-color: var(--primary);
		background: color-mix(in srgb, var(--primary) 8%, transparent);
		outline: none;
	}
</style>
