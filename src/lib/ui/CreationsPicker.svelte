<script lang="ts">
	import { resolve } from '$app/paths';
	import { dateFormatter } from '$lib/dates';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import type { Creation } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import { toSorted } from '$lib/util';
	import DrawingPencil from '~icons/ui/drawing-pencil';
	import QuestionCards from '~icons/ui/question-cards';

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
						<time datetime={new Date(lastEdited).toISOString()}>
							{dateToString(new Date(lastEdited))}
						</time>
						· {m.slides_count({ count: slidesCount })}
					</div>
				</div>
			</Card>
		{/each}
	</div>
{:else}
	<EmptyState icon={QuestionCards} title={m.no_quizzes_yet()}>
		{#snippet actions()}
			<div>
				<FancyAnchorButton href={resolve(localizeHref('/create'))}>
					<span class="new">
						<DrawingPencil height="1.2em" width="1.2em" />
						{m.start_blank()}
					</span>
				</FancyAnchorButton>
			</div>
		{/snippet}
	</EmptyState>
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

	.new {
		display: flex;
		align-items: center;
		gap: 0.3em;
		padding: 0 0.4em;
	}
</style>
