<script lang="ts">
	import { opensFrom } from '$lib/animation/openFrom';
	import type { ShareResult } from '$lib/clientOnly';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import * as m from '$lib/paraglide/messages.js';

	let {
		source,
		below = false
	}: {
		/** What was pressed to copy, which this shows next to */
		source: HTMLElement | undefined;
		below?: boolean;
	} = $props();

	let popover = $state<HTMLDivElement>();
	let result = $state<ShareResult>(true);
	let working = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	function open() {
		if (popover) opensFrom(popover, source);
		try {
			popover?.showPopover({ source });
		} catch {
			/* already shown */
		}
	}

	/** Says that a link is on its way, which takes a moment with pictures, then how it went. */
	export async function during(work: Promise<ShareResult>) {
		working = true;
		clearTimeout(timer);
		timer = setTimeout(open, 300);
		show(await work);
	}

	/** Says for a moment whether the copy went through. */
	export function show(outcome: ShareResult) {
		working = false;
		result = outcome;
		open();
		clearTimeout(timer);
		// a failure is news, and longer to read
		timer = setTimeout(
			() => {
				try {
					popover?.hidePopover();
				} catch {
					/* already hidden */
				}
			},
			result === true ? 1500 : result === 'too-big' ? 8000 : 4000
		);
	}
</script>

<div
	bind:this={popover}
	popover="manual"
	role="status"
	class="fuiz-popover outcome"
	class:below
	class:failed={!working && result !== true}
>
	{#if working}
		<span class="spinner"><LoadingCircle borderWidth={2} /></span>
		{m.making_link()}
	{:else if result === 'too-big'}
		{m.share_too_big()}
	{:else}
		{result ? m.copied() : m.copy_link_failed()}
	{/if}
</div>

<style>
	.outcome {
		max-width: min(18em, 90vw);
		position-try-fallbacks: flip-block, flip-inline;
	}

	.spinner {
		display: inline-block;
		vertical-align: -0.15em;
		width: 1em;
		height: 1em;
		margin-inline-end: 0.2em;
	}

	.below {
		position-area: bottom;
	}

	.failed {
		background: var(--danger-container);
		color: var(--on-danger-container);
	}
</style>
