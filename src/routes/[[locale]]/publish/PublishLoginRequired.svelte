<script lang="ts">
	import MediaFallback from '$lib/media/MediaFallback.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { Base64Media, PublishedFuiz } from '$lib/types';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import LibraryTile from '$lib/ui/LibraryTile.svelte';

	/** What publishing is for and what it takes, before anyone is sent to another site for it. */
	let {
		gitLoginUrl,
		title,
		slidesCount,
		cover,
		others
	}: {
		gitLoginUrl: string;
		title: string;
		slidesCount: number;
		cover: Base64Media | null | undefined;
		others: PublishedFuiz[];
	} = $props();

	/** Always two, whatever the library has to show */
	const behind = $derived([others[0], others[1]]);
</script>

<div class="before">
	<div class="words">
		<h1>{m.connect_gitlab_title()}</h1>
		<p>{m.library_on_gitlab()}</p>
		<div class="go">
			<FancyAnchorButton href={gitLoginUrl} palette="gitlab">
				<!-- i18n-ignore -->
				<span class="label">{m.continue_to({ name: 'GitLab' })}</span>
			</FancyAnchorButton>
		</div>
	</div>
	<!-- The quiz on top of others from the library, like a hand of cards -->
	<div class="hand">
		{#each behind as other, i (i)}
			<div class="held" aria-hidden="true">
				{#if other?.thumbnail}
					<img src={other.thumbnail} alt="" />
				{:else}
					<MediaFallback />
				{/if}
			</div>
		{/each}
		<div class="held own">
			<LibraryTile
				title={title.trim() || m.untitled()}
				image={cover ? { src: cover.Image.Base64.data, alt: cover.Image.Base64.alt } : undefined}
				{slidesCount}
				community={false}
			/>
		</div>
	</div>
</div>

<style>
	.before {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
		align-items: center;
		gap: 2.5em;
		min-height: min(32em, 60svh);
		padding: 0 0.6em;
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: clamp(2.1em, 4.6vw, 3.4em);
		font-weight: 800;
		line-height: 1.1;
		letter-spacing: -0.03em;
		text-wrap: balance;
		overflow-wrap: break-word;
	}

	p {
		max-width: 27em;
		margin: 1em 0 1.5em;
		font-size: 1.1em;
		line-height: 1.45;
		text-wrap: pretty;
	}

	.go {
		width: max-content;
		max-width: 100%;
	}

	.label {
		display: block;
		padding: 0.3em 1.2em;
		text-align: center;
		font-family: var(--alternative-font);
		font-size: 1.1em;
	}

	/* The others are a little smaller, to either side of the quiz itself */
	.hand {
		container-type: inline-size;
		display: grid;
		grid-template-columns: 52%;
		justify-content: center;
		align-items: center;
		padding-block: 2em;
	}

	.held {
		grid-area: 1 / 1;
		overflow: hidden;
		border-radius: 0.9em;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	.held:not(.own) {
		display: flex;
		aspect-ratio: 1.25;
		transform: translate(var(--aside), 5%) rotate(var(--turn)) scale(0.84);
	}

	.held:nth-child(1) {
		--aside: -46%;
		--turn: -9deg;
	}

	.held:nth-child(2) {
		--aside: 46%;
		--turn: 9deg;
	}

	.held > img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.own {
		z-index: 1;
		font-size: clamp(1rem, 4.2cqi, 1.5rem);
	}

	/* Nothing else in the row whose names it would have to match */
	.own :global(:is(.title, .meta)) {
		min-height: 0;
	}

	/* Spread from behind it */
	@media (prefers-reduced-motion: no-preference) {
		.held:not(.own) {
			animation: spread 0.5s 0.15s cubic-bezier(0.2, 0.9, 0.3, 1.1) backwards;
		}
	}

	@keyframes spread {
		from {
			transform: scale(0.84);
		}
	}

	@media (width <= 43.75rem) {
		.before {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.5em;
			min-height: 0;
			padding: 0;
		}

		.hand {
			order: -1;
			grid-template-columns: 56%;
			padding-block: 1em;
		}

		p {
			margin-block: 0.8em 1.2em;
			font-size: 1em;
		}

		.go {
			width: auto;
		}
	}
</style>
