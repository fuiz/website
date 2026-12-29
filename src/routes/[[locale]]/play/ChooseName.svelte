<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Textfield from '$lib/ui/Textfield.svelte';
	import EntryForm from './EntryForm.svelte';

	let {
		sending,
		errorMessage = '',
		setName
	}: {
		sending: boolean;
		errorMessage?: string;
		setName: (name: string) => void;
	} = $props();
	let name = $state('');
</script>

<EntryForm
	title={m.whats_your_name()}
	action={m.lets_start()}
	{sending}
	{errorMessage}
	focus
	onsubmit={() => setName(name)}
>
	<Textfield
		id="name"
		placeholder={m.nickname()}
		autocomplete="nickname"
		required={true}
		showInvalid={false}
		disabled={sending}
		bind:value={name}
	/>
</EntryForm>
