<script lang="ts">
	import type { Snippet } from 'svelte';
	import Keyboard from '~icons/ui/keyboard';

	/** What stands in the place of the answers while players type theirs. */
	let { children }: { children: Snippet } = $props();
</script>

<div class="prompt" data-appear="2">
	<Keyboard height="4em" width="4em" />
	<div class="text">{@render children()}</div>
</div>

<style>
	.prompt {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4em;
		padding: 2em 1em 3em;
		/* In the middle of the screen, unless a picture takes it. */
		margin-block: auto;
		opacity: 0.75;
	}

	.text {
		font-size: 1.5em;
		font-family: var(--alternative-font);
		text-align: center;
	}
</style>
