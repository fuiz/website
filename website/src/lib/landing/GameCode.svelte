<script lang="ts">
	import { resolve } from '$app/paths';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import QuietButton from '$lib/ui/QuietButton.svelte';

	/** Straight into a game. A plain form, so it works before any script does. */
</script>

<form action={resolve(localizeHref('/play'))}>
	<input
		class="text-box"
		name="code"
		aria-label={m.game_code()}
		placeholder={m.game_code()}
		required
		inputmode="numeric"
		autocomplete="off"
		enterkeyhint="go"
	/>
	<div class="join"><QuietButton type="submit">{m.join()}</QuietButton></div>
</form>

<style>
	form {
		display: flex;
		gap: 0.4em;
		width: 100%;
		height: 100%;
	}

	input {
		flex: 1;
		width: 0;
		min-width: 0;
		padding: 0 0.7em;
		font: inherit;
	}

	.join {
		display: flex;
	}

	/* As tall as the field beside it */
	.join > :global(button) {
		margin: 0;
	}
</style>
