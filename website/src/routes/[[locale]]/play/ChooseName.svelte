<script lang="ts">
	import type { NameProblem } from '$lib/client';
	import * as m from '$lib/paraglide/messages.js';
	import { nameProblemText } from '$lib/play/fromClient';
	import Textfield from '$lib/ui/Textfield.svelte';
	import EntryForm from './EntryForm.svelte';
	import { charactersOver } from './playerName';

	let {
		sending,
		problem,
		setName
	}: {
		sending: boolean;
		/** What was wrong with the last one. */
		problem: NameProblem | null;
		setName: (name: string) => void;
	} = $props();
	let name = $state('');

	/** What is wrong with the name before the server has even seen it. */
	let mistake = $state('');

	function submit() {
		// Phone keyboards leave a space behind a word they completed.
		const wanted = name.trim();
		const over = charactersOver(wanted);
		mistake = wanted === '' ? m.cannot_empty() : over > 0 ? m.name_too_long({ count: over }) : '';
		if (mistake === '') setName(wanted);
		else document.getElementById('name')?.focus();
	}
</script>

<EntryForm
	title={m.whats_your_name()}
	action={m.lets_start()}
	{sending}
	errorMessage={mistake || (problem ? nameProblemText(problem) : '')}
	focus
	onsubmit={submit}
>
	<!-- The name goes from here to the top of the screen, where it stays. -->
	<div data-keep={`name:${name.trim()}`}>
	<Textfield
		id="name"
		placeholder={m.nickname()}
		centered
		autocomplete="nickname"
		required={true}
		showInvalid={false}
		disabled={false}
		readonly={sending}
		bind:value={name}
	/>
	</div>
</EntryForm>
