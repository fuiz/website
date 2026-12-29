<script lang="ts">
	import { medalColors } from '$lib/clientOnly';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import Card from '$lib/ui/Card.svelte';
	import WorkspacePremiumOutline from '~icons/material-symbols/workspace-premium-outline';

	let {
		name,
		score,
		position,
		behind,
		next = position,
		tied = behind === 0,
		earned = 0,
		final
	}: {
		name: string;
		score: number;
		position: number | undefined;
		/** Points to the next score up. Absent for the leaders, and from older servers. */
		behind: number | undefined;
		/** The place that score holds, counted from 1. */
		next?: number;
		/** Whether someone else is on the same score. */
		tied?: boolean;
		/** Points the question before this screen brought in. */
		earned?: number | null;
		final: boolean;
	} = $props();
</script>

<PlayerLayout {name} {score} centered>
	<div class="stack" class:final data-spoken>
		{#if score === 0}
			<!-- Everyone without points shares the bottom, so a medal would mean nothing. -->
			<Card padding="0.5em 1em" class="none"><p>{final ? m.points_earned({ count: 0, shown: (0).toLocaleString(getLocale()) }) : m.no_points_yet()}</p></Card>
			{#if !final}
				<div class="news"><p class="behind">{m.catch_up()}</p></div>
			{/if}
		{:else if position !== undefined}
			<div
				class="card-wrap"
				style:--medal-color={position < 3 ? medalColors[position] : 'var(--on-surface)'}
			>
				{#if position < 3}
					<Card padding="0.8em 1.2em" gap="0.2em" class="medal">
						<div class="medal-icon">
							<WorkspacePremiumOutline height="100%" width="100%" title={m.medal()} />
						</div>
						<p class="medal-label">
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
					<Card padding="0.3em 0.6em" class="rank"><p>#{position + 1}</p></Card>
				{/if}
				<p class="sticker" class:under={position >= 3}>
					{#if position < 3}
						{final ? m.great_job() : m.keep_it_up()}
					{:else}
						{final ? m.not_bad() : m.catch_up()}
					{/if}
				</p>
			</div>
			<div class="news">
				{#if !final && earned}
					<p class="behind">
						<!-- The mark keeps the plus ahead of the number in Arabic -->
						{m.points_earned({
							count: earned,
							shown: `\u200e+${earned.toLocaleString(getLocale())}`
						})}
					</p>
				{/if}
				{#if tied}
					<p class="behind">{m.shared_place()}</p>
				{/if}
				{#if !final && behind && next !== undefined}
					<p class="behind">
						{m.points_behind_place({
							count: behind,
							shown: behind.toLocaleString(getLocale()),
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

	@media (prefers-reduced-motion: reduce) {
		.stack.final {
			animation: none;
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
		font-size: 5em;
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
		font-size: 1.2em;
		transform: rotate(-3deg);
	}
</style>
