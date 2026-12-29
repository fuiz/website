<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import type { SVGAttributes } from 'svelte/elements';

	/**
	 * A place with nothing in it: what belongs there, on the front of a fan of cards like the
	 * logo's, and the way to get some. The ghost is for what went wrong or went missing.
	 */
	let {
		icon: Icon,
		title,
		detail = undefined,
		quiet = false,
		heading = undefined,
		actions = undefined
	}: {
		icon: Component<SVGAttributes<SVGSVGElement>>;
		title: string;
		detail?: string | undefined;
		/** Without colour, where nothing is waiting to be made: nothing was found, or nobody answered. */
		quiet?: boolean;
		/** The level of the title, where it heads a part of the page. */
		heading?: 'h2' | 'h3' | undefined;
		actions?: Snippet | undefined;
	} = $props();
</script>

<div class={['empty', { quiet }]}>
	<div class="fan" aria-hidden="true">
		<div class="card start palette-1"></div>
		<div class="card end palette-3"></div>
		<div class="card front"><Icon height="1.9em" width="1.9em" /></div>
	</div>
	<svelte:element this={heading ?? 'p'} class="title">{title}</svelte:element>
	{#if detail}
		<p class="detail">{detail}</p>
	{/if}
	{#if actions}
		<div class="actions">{@render actions()}</div>
	{/if}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.35em;
		padding: 1.5em 1em;
		text-align: center;
	}

	.fan {
		position: relative;
		width: 3.1em;
		height: 4em;
		margin-bottom: 0.9em;
	}

	.card {
		position: absolute;
		inset: 0;
		border-radius: 0.45em;
		/* The cut between the cards, as between the parts of an icon */
		box-shadow: 0 0 0 0.16em var(--behind, var(--surface));
		transform-origin: 50% 110%;
	}

	.start {
		background: var(--btn-bg);
		transform: rotate(-17deg);
	}

	.end {
		background: var(--btn-bg);
		transform: rotate(17deg);
	}

	.front {
		display: grid;
		place-items: center;
		background: var(--primary);
		color: var(--on-primary);
	}

	.quiet .card {
		background: var(--surface-container-high);
	}

	.quiet .front {
		background: color-mix(in srgb, var(--on-surface) 24%, var(--surface));
		color: var(--on-surface);
	}

	/* The hand is dealt as the place shows up. */
	@media (prefers-reduced-motion: no-preference) {
		.start,
		.end {
			animation: deal var(--move) var(--ease-pop) backwards;
		}
	}

	@keyframes deal {
		from {
			transform: none;
		}
	}

	.title {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.25em;
		font-weight: 700;
		line-height: 1.25;
		text-wrap: balance;
	}

	.detail {
		margin: 0;
		max-width: 36ch;
		color: var(--on-surface-variant);
		line-height: 1.4;
		text-wrap: balance;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5em;
		margin-top: 0.8em;
	}

	/* Fills are dropped there */
	@media (forced-colors: active) {
		.card {
			border: 1px solid CanvasText;
			background: Canvas;
		}
	}
</style>
