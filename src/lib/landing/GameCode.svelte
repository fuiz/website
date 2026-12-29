<script lang="ts">
	import { resolve } from '$app/paths';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	/** Straight into a game. A plain form, so it works before any script does. */
</script>

<form action={resolve(localizeHref('/play'))}>
	<input
		name="code"
		aria-label={m.game_code()}
		placeholder={m.game_code()}
		required
		inputmode="numeric"
		autocomplete="off"
		enterkeyhint="go"
	/>
	<button type="submit">{m.join()}</button>
</form>

<style>
	form {
		display: flex;
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		border: 2px solid var(--outline);
		border-radius: 0.65em;
		overflow: hidden;
		background: var(--surface-raised);
	}

	form:focus-within {
		border-color: var(--on-surface);
	}

	input {
		flex: 1;
		width: 0;
		min-width: 0;
		padding: 0 0.9em;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		outline: none;
	}

	input::placeholder {
		color: inherit;
		opacity: 0.68;
	}

	button {
		padding: 0 1.1em;
		border: 0;
		background: var(--on-surface);
		color: var(--surface);
		font: inherit;
		font-family: var(--alternative-font);
		font-weight: 800;
		cursor: pointer;
		transition: background-color var(--quick) var(--ease-out);
	}

	button:hover {
		background: color-mix(in srgb, var(--on-surface) 85%, var(--surface));
	}

	button:focus-visible {
		outline: 3px solid var(--surface);
		outline-offset: -5px;
	}
</style>
