<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	/** The way on to the next question, in the same place under each. */
	let {
		next,
		onColour = false
	}: {
		next: () => void;
		/** Whether the screen is flooded with the colour of a right answer */
		onColour?: boolean;
	} = $props();

	// What was pressed for the answer is gone, and the keyboard goes on from here
	function takeFocus(node: HTMLElement) {
		if (document.activeElement && document.activeElement !== document.body) return;
		node.querySelector('button')?.focus({ preventScroll: true });
	}
</script>

<div class={['next', { 'on-colour': onColour }]} {@attach takeFocus}>
	<FancyButton onclick={next}><span class="label">{m.next()}</span></FancyButton>
</div>

<style>
	.next {
		flex: none;
		box-sizing: border-box;
		width: min(24em, 100%);
		margin: 0 auto;
		padding: 0.6em 1em 1em;
	}

	/* White like the sign above it: red would clash with the blue. */
	.on-colour {
		--btn-bg: #fff;
		--btn-deep: color-mix(in srgb, var(--correct) 30%, #fff);
		--btn-fg: color-mix(in srgb, var(--correct) 80%, #000);
	}

	.label {
		display: block;
		padding: 0.15em 0;
		font-size: 1.1em;
	}
</style>
