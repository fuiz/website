<script module lang="ts">
	/** A few cards have the screen to themselves, so they are larger. In em. */
	export const cardSize = (count: number) =>
		count <= 6 ? 1.7 : count <= 12 ? 1.4 : count <= 24 ? 1.2 : 1;
</script>

<script lang="ts">
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import { paletteClass } from '$lib/palette';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Bubbles from '~icons/ui/bubbles';

	export type Response = {
		text: string;
		/** Shown as a badge: a repeat count, a vote tally, whatever fits. */
		badge?: number;
	};

	/**
	 * A card wall of written responses, used for open-ended answers and for the
	 * brainstorm board. Cards flow into as many columns as the width allows and
	 * the screen scrolls when there are more than it can hold.
	 */
	let {
		responses,
		emptyMessage = undefined,
		emptyIcon = Bubbles,
		badgeLabel = undefined
	}: {
		responses: Response[];
		emptyMessage?: string | undefined;
		emptyIcon?: typeof Bubbles;
		/** Screen-reader description of what the badge counts. */
		badgeLabel?: string | undefined;
	} = $props();

	let wall = $state<HTMLElement>();

	// A new one fades in at the end, and the others make room when they all get smaller.
	carryOver(
		() => responses.length,
		() => 'wall',
		() => wall
	);
</script>

{#if responses.length === 0}
	<div class="empty" data-spoken data-appear><EmptyState icon={emptyIcon} title={emptyMessage ?? m.no_responses()} quiet /></div>
{:else}
	<ul bind:this={wall} class="wall" class:packed={responses.length > 24} style:--size="{cardSize(responses.length)}em">
		{#each responses as response, index (index)}
			<!-- The room is told the favourites; the rest are there to be read. -->
			<li
				class={['card', paletteClass(index)]}
				data-keep="card-{response.text}"
				data-appear={index}
				data-spoken={index < 3 && response.badge ? '' : undefined}
			>
				<span class="text"><bdi>{response.text}</bdi></span>
				{#if response.badge !== undefined && response.badge > 0}
					<span class="badge" data-appear>
						{response.badge}
						{#if badgeLabel}<span class="for-screen-readers">{badgeLabel}</span>{/if}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.wall {
		list-style: none;
		margin: 0;
		padding: 0.6em;
		font-size: var(--size);
		box-sizing: border-box;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(14em, 100%), 1fr));
		align-content: start;
		gap: 0.5em;
	}

	.card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
		padding: 0.55em 0.7em;
		border-radius: 0.55em;
		background: var(--btn-bg);
		box-shadow: 0 0.2em 0 var(--btn-deep);
		color: #ffffff;
		overflow-wrap: anywhere;
	}

	/* With a whole class's ideas, the room goes to the words rather than around them. */
	.packed {
		grid-template-columns: repeat(auto-fill, minmax(min(17em, 100%), 1fr));
		gap: 0.3em;
		padding: 0.4em;
	}

	.packed .card {
		padding: 0.3em 0.5em;
	}

	.packed .text {
		line-height: 1.2;
	}

	.text {
		flex: 1;
		min-width: 0;
		line-height: 1.3;
	}

	.badge {
		position: relative;
		flex: none;
		display: grid;
		place-items: center;
		min-width: 1.7em;
		height: 1.7em;
		padding: 0 0.4em;
		border-radius: 1em;
		background: rgba(255, 255, 255, 0.92);
		color: var(--btn-deep);
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 0.9em;
	}

	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.empty {
		display: grid;
		place-items: center;
		height: 100%;
		font-size: 1.4em;
	}

	@media (max-width: 600px) {
		.wall {
			font-size: 1em;
		}
	}
</style>
