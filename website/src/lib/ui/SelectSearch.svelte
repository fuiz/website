<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import { composes } from '$lib/text/typing';
	import Search from '~icons/ui/search';

	/** Narrows down the choices of a SelectMenu that has many */
	let {
		value = $bindable(),
		onenter
	}: {
		value: string;
		/** Enter picks the first of what was found, rather than sending the form this is in */
		onenter: () => void;
	} = $props();
</script>

<label class="search text-box">
	<Search height="1em" width="1em" />
	<input
		type="text"
		placeholder={m.search()}
		aria-label={m.search()}
		autocomplete="off"
		bind:value
		onkeydown={(event) => {
			if (event.key !== 'Enter' || composes(event)) return;
			event.preventDefault();
			if (value.trim()) onenter();
		}}
	/>
</label>

<style>
	.search {
		display: flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.3em 0.5em;
		cursor: text;
	}

	.search:focus-within {
		border-color: var(--on-surface);
	}

	input {
		appearance: none;
		flex: 1;
		min-width: 0;
		padding: 0;
		border: none;
		outline: none;
		background: none;
		font: inherit;
		color: inherit;
	}
</style>
