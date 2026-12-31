<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Textfield from '$lib/ui/Textfield.svelte';
	import Search from '~icons/ui/search';

	let { term = $bindable(), onenter }: { term: string; onenter: () => void } = $props();
</script>

<search>
	<form
		onsubmit={(event) => {
			event.preventDefault();
			onenter();
		}}
	>
		<Textfield
			id="search"
			required={false}
			disabled={false}
			bind:value={term}
			placeholder={m.search()}
			inputmode="search"
			enterkeyhint="search"
		>
			{#snippet leading()}<Search height="1.1em" width="1.1em" aria-hidden="true" />{/snippet}
		</Textfield>
	</form>
</search>
