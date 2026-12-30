<script lang="ts">
	import type { Snippet } from 'svelte';
	import MediaDisplay from '$lib/media/MediaDisplay.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLook } from '$lib/presentation.svelte';
	import { symbolFor } from '$lib/symbols';
	import type { Media } from '$lib/types';
	import Check from '~icons/ui/check';
	import Close from '~icons/ui/close';

	/** What an answer that is a picture shows: the picture, with its symbol under it. */
	let {
		index,
		media,
		fill = false,
		beside = false,
		correct = undefined,
		checkbox = undefined
	}: {
		index: number;
		media: Media;
		/** Whether it takes the room its button has, rather than a height of its own */
		fill?: boolean;
		/** Whether its symbol is beside it instead, as with an answer in words */
		beside?: boolean;
		correct?: boolean | undefined;
		/** For when several can be picked */
		checkbox?: Snippet;
	} = $props();

	const look = getLook();
	let symbol = $derived(symbolFor(look.symbols, index));
</script>

<span class={['face', { fill, beside }]} data-spoken>
	<span class="picture"><MediaDisplay {media} fit="contain" inAnswer /></span>
	<span class="foot">
		{#if checkbox}<span class="side">{@render checkbox()}</span>{/if}
		<symbol.icon title={symbol.label()} height="1.4em" width="1.4em" />
		{#if correct !== undefined}
			<span class="side end">
				{#if correct}
					<Check height="1em" title={m.correct()} />
				{:else}
					<Close height="1em" title={m.wrong()} />
				{/if}
			</span>
		{/if}
	</span>
</span>

<style>
	.face {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
		width: 100%;
		height: 100%;
		box-sizing: border-box;
		padding: 0.15em 0.15em 0;
	}

	.picture {
		container-type: size;
		display: flex;
		align-items: center;
		justify-content: center;
		height: var(--picture-height, 34cqh);
	}

	.fill .picture {
		flex: 1;
		height: auto;
		min-height: 4em;
	}

	.foot {
		position: relative;
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 1.6em;
	}

	.beside {
		flex-direction: row-reverse;
		gap: 0.4em;
		padding: 0.15em;
	}

	.beside .picture {
		flex: 1;
	}

	.beside .foot {
		width: 1.6em;
	}

	.beside .end {
		inset-block-end: 0.1em;
		inset-inline: 0;
		justify-content: center;
	}

	.side {
		position: absolute;
		inset-inline-start: 0.2em;
		display: flex;
	}

	.end {
		inset-inline: auto 0.2em;
	}
</style>
