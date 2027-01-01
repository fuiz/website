<script module lang="ts">
	/** The place this player was last shown, to tell where they have moved from. */
	let last: { game: string | undefined; index: number; position: number } | undefined;
</script>

<script lang="ts">
	import type { PlayerStanding } from '$lib/client';
	import { formatNumber } from '$lib/language/numbers';
	import { medalColors } from '$lib/ui/palette';
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/common/player/PlayerLayout.svelte';
	import Card from '$lib/ui/Card.svelte';
	import WorkspacePremiumOutline from '~icons/ui/medal';
	import { getPlayerGame } from '$lib/question-types/common/player/game';

	let {
		name,
		score,
		standing,
		earned = 0,
		final
	}: {
		name: string;
		score: number;
		/** Where the player stands, unless the game keeps scores to itself. */
		standing: PlayerStanding | null;
		/** Points the question before this screen brought in. */
		earned?: number | null;
		final: boolean;
	} = $props();

	let position = $derived(standing?.position);
	let behind = $derived(standing?.behind);
	/** The place of the next score up, as players count them. */
	let next = $derived(
		standing?.next_position === undefined ? position : standing.next_position + 1
	);

	const playerGame = getPlayerGame();
	const game = playerGame?.code;
	const slideIndex = playerGame?.slideIndex ?? 0;

	/** The place before this question, if it was another. */
	// svelte-ignore state_referenced_locally
	const from =
		!final && last && last.game === game && last.index < slideIndex && last.position !== position
			? last.position
			: undefined;
	$effect(() => {
		if (position !== undefined && score > 0) last = { game, index: slideIndex, position };
	});

	// Up a place comes from below, and down from above.
	let moved = $derived(
		from === undefined || position === undefined ? undefined : from > position ? 'up' : 'down'
	);
	/** Between two numbers it is the number that rolls on; a medal comes in whole. */
	let rolls = $derived(moved && from !== undefined && from >= 3 && (position ?? 0) >= 3);
</script>

<PlayerLayout {name} {score} centered leaves>
	<div class={['stack', { final: final && score > 0 }]} data-spoken>
		{#if score === 0}
			<!-- Everyone without points shares the bottom, so a medal would mean nothing. -->
			<Card padding="0.5em 1em" class="none"><p>{final ? m.points_earned({ count: 0, shown: formatNumber(0) }) : m.no_points_yet()}</p></Card>
			{#if !final}
				<div class="news"><p class="behind">{m.catch_up()}</p></div>
			{/if}
		{:else if position !== undefined}
			<div
				class={['card-wrap', !rolls && moved]}
				data-appear={final || (moved && !rolls) ? undefined : ''}
				style:--medal-color={position < 3 ? medalColors[position] : 'var(--on-surface)'}
			>
				{#if position < 3}
					<Card padding="0.8em 1.2em" gap="0.2em" class="medal">
						<div class="medal-icon">
							<WorkspacePremiumOutline height="100%" width="100%" title={m.medal()} />
						</div>
						<p class="medal-label" data-keep="place">
							{#if position === 0}
								{m.first()}
							{:else if position === 1}
								{m.second()}
							{:else}
								{m.third()}
							{/if}
						</p>
					</Card>
				{:else}
					<Card padding="0.3em 0.6em" class="rank">
						<p
							class={['number', rolls && moved]}
							data-keep="place"
							data-from={rolls && from !== undefined ? `#${from + 1}` : undefined}
						>
							<span>#{position + 1}</span>
						</p>
					</Card>
				{/if}
				<p class={['sticker', { under: position >= 3 }]}>
					{#if position < 3}
						{final ? m.great_job() : m.keep_it_up()}
					{:else}
						{final ? m.not_bad() : m.catch_up()}
					{/if}
				</p>
			</div>
			<div class="news" data-appear={final ? undefined : '1'}>
				{#if !final && earned}
					<p class="behind">
						<!-- The mark keeps the plus ahead of the number in Arabic -->
						{m.points_earned({
							count: earned,
							shown: `\u200e+${formatNumber(earned)}`
						})}
					</p>
				{/if}
				{#if standing?.tied}
					<p class="behind">{m.shared_place()}</p>
				{/if}
				{#if !final && behind && next !== undefined}
					<p class="behind">
						{m.points_behind_place({
							count: behind,
							shown: formatNumber(behind),
							place: next
						})}
					</p>
				{/if}
			</div>
		{:else}
			{m.not_there()}
		{/if}
	</div>
</PlayerLayout>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		align-items: center;
		font-family: var(--alternative-font);
	}

	/* The final place has been waited for, so it arrives with a pop. */
	.stack.final {
		animation: pop 0.4s var(--ease-pop) backwards;
	}

	@keyframes pop {
		from {
			opacity: 0;
			transform: scale(0.8);
		}
	}

	.card-wrap.up,
	.card-wrap.down {
		--shift: 3em;
		animation: move var(--move) var(--ease-out) backwards;
	}

	.card-wrap.down {
		--shift: -3em;
	}

	@keyframes move {
		from {
			opacity: 0;
			transform: translateY(var(--shift));
		}
	}

	.number {
		position: relative;
	}

	.number > span {
		display: block;
	}

	/* Long enough for the old place to be recognised */
	.number.up,
	.number.down {
		--away: -130%;
	}

	.number.down {
		--away: 130%;
	}

	.number:is(.up, .down)::before {
		content: attr(data-from) / '';
		position: absolute;
		inset-inline: 0;
		display: flex;
		justify-content: center;
		opacity: 0;
		animation: roll-out var(--move) 280ms var(--ease-out) backwards;
	}

	.number:is(.up, .down) > span {
		animation: roll-in var(--move) 280ms var(--ease-out) backwards;
	}

	@keyframes roll-out {
		from {
			opacity: 1;
		}
		to {
			opacity: 1;
			transform: translateY(var(--away));
		}
	}

	@keyframes roll-in {
		from {
			transform: translateY(calc(-1 * var(--away)));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.stack.final,
		.card-wrap,
		.number > span,
		.number::before {
			animation: none !important;
		}
	}

	.card-wrap {
		/* The medal color mixed toward the text color: darker in light mode, lighter in
		   dark mode, so silver stays readable on its own tinted card. */
		--medal-ink: color-mix(in srgb, var(--medal-color) 52%, var(--on-surface));
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.card-wrap :global(.medal) {
		--card-bg: color-mix(in srgb, var(--medal-color) 20%, var(--surface-raised));
		align-items: center;
		justify-content: center;
	}

	/* Smaller on a phone on its side, to leave room for the words around it. */
	.medal-icon {
		width: min(200px, 42dvh);
		height: min(200px, 42dvh);
		color: var(--medal-ink);
	}

	.medal-label {
		color: var(--medal-ink);
		font-weight: 800;
		font-size: 1.1em;
	}

	.card-wrap :global(.rank) {
		--card-radius: 0.25em;
		align-items: center;
		justify-content: center;
		/* With the browser's text at its largest, it still fits a phone. */
		font-size: min(5em, 24vw);
		font-weight: 800;
		line-height: 1;
	}

	.sticker {
		position: absolute;
		top: -0.6em;
		right: -0.8em;
		background: var(--medal-ink);
		color: var(--surface);
		font-weight: 800;
		padding: 0.3em 0.7em;
		border-radius: 0.4em;
		font-size: 1em;
		transform: rotate(6deg);
		box-shadow: 0 0.1em 0.3em color-mix(in srgb, var(--on-surface) 25%, transparent);
		white-space: nowrap;
	}

	p {
		margin: 0;
	}

	.behind {
		margin-top: 1.4em;
		padding-inline: 1em;
		font-size: 1.2em;
		font-weight: 600;
		text-align: center;
	}

	.behind + .behind {
		margin-top: 0.3em;
	}

	/* A phone on its side has no room below the card, but plenty beside it. */
	@media (orientation: landscape) and (max-height: 30em) {
		.stack {
			flex-direction: row;
			justify-content: center;
			gap: 1.2em;
		}

		.news > .behind:first-child {
			margin-top: 0;
		}

		.news .behind {
			text-align: start;
		}
	}

	/* A rank is a small card: over its corner, the sticker would hide the number. */
	.sticker.under {
		position: static;
		margin-top: -0.4em;
		font-size: min(1.2em, 6vw);
		transform: rotate(-3deg);
	}
</style>
