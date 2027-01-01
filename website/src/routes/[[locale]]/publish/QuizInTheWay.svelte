<script module lang="ts">
	export interface InTheWay {
		title: string;
		/** Who made it, where that isn't the reader */
		author?: string;
		slidesCount: number;
		language?: string;
		image?: string;
		/** Where it can be seen, and what the link there says */
		href: string;
		label: string;
	}
</script>

<script lang="ts">
	import { whenBroken } from '$lib/media/whenBroken';
	import * as m from '$lib/paraglide/messages.js';

	/** The quiz that keeps this one from being published, as a link to it. */
	let { quiz }: { quiz: InTheWay } = $props();

	/** The picture that couldn't be loaded, which is left out */
	let broken = $state<string>();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the page, or on GitLab -->
<a href={quiz.href}>
	{#if quiz.image && quiz.image !== broken}
		<img src={quiz.image} alt="" {@attach whenBroken(() => (broken = quiz.image))} />
	{/if}
	<span class="about">
		<span class="title" dir="auto" lang={quiz.language}>{quiz.title}</span>
		<span class="details">
			{#if quiz.author}<bdi>{quiz.author}</bdi>{/if}
			<span class="count">{m.slides_count({ count: quiz.slidesCount })}</span>
		</span>
		<span class="label">{quiz.label}</span>
	</span>
</a>

<style>
	a {
		display: flex;
		align-items: center;
		gap: 1em;
		border-radius: 0.6em;
		color: inherit;
		line-height: 1.3;
		text-decoration: none;
	}

	a:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 5px;
	}

	img {
		flex: none;
		box-sizing: border-box;
		width: var(--picture, 9em);
		aspect-ratio: 16 / 10;
		border: 1px solid color-mix(in srgb, var(--on-surface) 15%, transparent);
		border-radius: 0.6em;
		object-fit: cover;
	}

	.about {
		display: grid;
		justify-items: start;
		gap: 0.2em;
		min-width: 0;
	}

	.title {
		font-weight: 500;
		overflow-wrap: anywhere;
	}

	.details {
		display: flex;
		flex-wrap: wrap;
		column-gap: 0.4em;
		color: var(--on-surface-variant);
		font-size: 0.85em;
	}

	bdi {
		overflow-wrap: anywhere;
	}

	bdi::after {
		content: '·';
		margin-inline-start: 0.4em;
	}

	.count {
		white-space: nowrap;
	}

	.label {
		margin-top: 0.35em;
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}

	a:hover .label {
		text-decoration-thickness: 2px;
	}

	/* Next to a long title, so that the title gets the room */
	@media (width <= 43.75rem) {
		a {
			align-items: start;
			gap: 0.8em;
		}

		img {
			width: 5.5em;
		}

		/* One under the other, where a dot between them could end up at the end of a line */
		.details {
			flex-direction: column;
		}

		bdi::after {
			content: none;
		}
	}
</style>
