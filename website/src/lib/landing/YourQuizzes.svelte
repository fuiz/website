<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { shortDate } from '$lib/language/dates';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import type { Creation } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Pencil from '~icons/ui/pencil';
	import ScreenPlay from '~icons/ui/screen-play';
	import { OWN_SHOWN } from './ownQuizzes';

	/**
	 * The quizzes last worked on, each to be started at once. Until they are read there are as many
	 * empty cards as there will be quizzes, so nothing below moves.
	 */
	let { creations }: { creations: Creation[] | undefined } = $props();

	const go = (path: string) => goto(resolve(localizeHref(path)));
</script>

<div class="own">
	{#each { length: OWN_SHOWN }, i}
		{const quiz = $derived(creations?.[i])}
		{#if quiz}
			{const title = $derived(quiz.title.trim() || m.untitled())}
			{const href = $derived(resolve(localizeHref(`/quiz/${quiz.id}`)))}
			<Card padding="0" class="quiz" data-fuiz={quiz.id}>
				<a class="cover" {href} tabindex="-1" aria-hidden="true" data-transition="cover">
					<MediaContainer media={quiz.media} fit="cover" />
				</a>
				<div class="info">
					<a class="name" {href} dir="auto" {title} data-transition="title">{title}</a>
					<div class="foot">
						<span class="desc">
							<time datetime={new Date(quiz.lastEdited).toISOString()}>{shortDate(quiz.lastEdited)}</time> •
							<span>{m.slides_count({ count: quiz.slidesCount })}</span>
						</span>
						<div class="start">
							{#if quiz.slidesCount > 0}
								<QuietButton onclick={() => go(`/quiz/${quiz.id}/host`)}>
									<ScreenPlay height="1.2em" width="1.2em" aria-hidden="true" />
									{m.host()}
								</QuietButton>
							{:else}
								<QuietButton onclick={() => go(`/quiz/${quiz.id}/edit`)}>
									<Pencil height="1.2em" width="1.2em" aria-hidden="true" />
									{m.edit()}
								</QuietButton>
							{/if}
						</div>
					</div>
				</div>
			</Card>
		{:else if !creations}
			<Card padding="0" class="quiz" aria-hidden="true">
				<div class="cover"></div>
				<div class="info"></div>
			</Card>
		{/if}
	{/each}
</div>

<style>
	.own {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--gap);
	}

	.cover {
		position: relative;
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: var(--surface-container);
	}

	.info {
		box-sizing: border-box;
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 0.5em;
		min-width: 0;
		min-height: 7em;
		padding: 0.7em 0.8em 0.8em;
	}

	.name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		border-radius: 0.2em;
		color: inherit;
		font-size: 1.15em;
		font-weight: 500;
		line-height: 1.25;
		text-decoration: none;
		overflow-wrap: anywhere;
	}

	.name:hover {
		text-decoration: underline;
		text-decoration-thickness: 0.08em;
		text-underline-offset: 0.2em;
	}

	.name:focus-visible {
		outline: 2px solid var(--on-surface);
	}

	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6em;
	}

	.desc {
		color: var(--on-surface-variant);
		font-size: 0.9em;
	}

	.desc :is(time, span) {
		white-space: nowrap;
	}

	.start {
		flex: none;
	}

	/* One or two would be huge, or leave places empty: they lie down, the picture at one side. */
	:global([data-quizzes='1']) .own {
		grid-template-columns: minmax(0, 1fr);
	}

	:global([data-quizzes='2']) .own {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	:global([data-quizzes='1']) .own > :global(:nth-child(n + 2)),
	:global([data-quizzes='2']) .own > :global(:nth-child(n + 3)) {
		display: none;
	}

	:global(:is([data-quizzes='1'], [data-quizzes='2'])) .own :global(.quiz) {
		flex-direction: row;
	}

	:global(:is([data-quizzes='1'], [data-quizzes='2'])) .cover {
		flex: none;
		width: 45%;
		min-height: 11em;
	}

	:global([data-quizzes='1']) .cover {
		width: 22em;
	}

	:global([data-quizzes='1']) .name {
		font-size: 1.5em;
	}

	/* With room to spare at the end, what goes with it is kept together */
	:global([data-quizzes='1']) .info {
		justify-content: center;
		gap: 0.3em;
		padding-inline: 1.4em;
	}

	:global([data-quizzes='1']) .foot {
		flex-direction: column;
		align-items: flex-start;
	}

	/* On a phone all of them do, one under the other. */
	@media (width <= 43.75rem) {
		.own,
		:global([data-quizzes='2']) .own {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.7em;
		}

		.own :global(.quiz) {
			flex-direction: row;
		}

		.cover,
		:global(:is([data-quizzes='1'], [data-quizzes='2'])) .cover {
			flex: none;
			width: 36%;
			min-height: 0;
			aspect-ratio: auto;
		}

		.name,
		:global([data-quizzes='1']) .name {
			font-size: 1.05em;
		}

		.info,
		:global([data-quizzes='1']) .info {
			padding: 0.6em 0.7em 0.7em;
		}

		.foot {
			flex-wrap: wrap;
			gap: 0.3em 0.6em;
		}
	}
</style>
