<script lang="ts">
	import Modal from '$lib/feedback/Modal.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import type { Standings } from './podium';

	/** "And 5 more", opening the full list of places. */
	let {
		standings,
		shown
	}: { standings: Standings /** How many are already on screen. */; shown: number } = $props();

	let modal = $state<Modal>();
</script>

<button type="button" aria-haspopup="dialog" onclick={() => modal?.open()}>
	{m.and_more({ count: standings.length - shown })}
</button>

<Modal bind:this={modal} width="min(26em, calc(100vw - 2em))">
	<h2>{m.scores()}</h2>
	<!-- Focusable so the arrow keys scroll it. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<ol tabindex="0">
		{#each standings as [name, score], index (index)}
			<li>
				<span class="place">{index + 1}</span>
				<bdi class="name">{name}</bdi>
				<span class="score">{score.toLocaleString(getLocale())}</span>
			</li>
		{/each}
	</ol>
</Modal>

<style>
	button {
		appearance: none;
		padding: 0.45em 0.8em;
		border: 1px solid var(--outline);
		border-bottom-width: calc(1px + 0.15em);
		border-radius: 0.6em;
		background: var(--surface);
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	button:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	button:focus-visible,
	ol:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	h2 {
		font-family: var(--alternative-font);
		margin: 0 0 0.5em;
		text-align: start;
		font-size: 1.25em;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
		text-align: start;
		font-weight: 600;
		max-height: min(65dvh, 30em);
		overflow-y: auto;
		/* A shadow at an edge with more rows past it: covers that scroll with the rows
		   hide it at either end of the list. */
		--shade: color-mix(in srgb, var(--shadow-color) 45%, transparent);
		background:
			linear-gradient(var(--surface-container) 40%, transparent) top / 100% 2em no-repeat local,
			linear-gradient(transparent, var(--surface-container) 60%) bottom / 100% 2em no-repeat local,
			linear-gradient(var(--shade), transparent) top / 100% 0.7em no-repeat scroll,
			linear-gradient(transparent, var(--shade)) bottom / 100% 0.7em no-repeat scroll;
	}

	li {
		display: grid;
		grid-template-columns: 2em minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 0.7em;
		padding: 0.4em 0.5em;
	}

	li + li {
		border-top: 1px solid var(--surface-container-high);
	}

	.place,
	.score {
		font-family: var(--alternative-font);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.place {
		text-align: end;
		color: var(--on-surface-variant);
	}

	.name {
		overflow-wrap: anywhere;
	}
</style>
