<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { checkGame, readGameCode } from '$lib/game/connection';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import Textfield from '$lib/ui/Textfield.svelte';
	import EntryForm from './EntryForm.svelte';

	let {
		code = undefined,
		left = '',
		problem = ''
	}: {
		/** The game that was tried, for the player to correct or try again. */
		code?: string;
		/** A game just come out of, to go back into. */
		left?: string;
		/** Why they are not in it. */
		problem?: string;
	} = $props();

	let sending = $state(false);
	// svelte-ignore state_referenced_locally
	let gameCode = $state(code ?? left);
	let errorMessage = $derived(problem);

	async function submit() {
		const entered = readGameCode(gameCode);
		sending = true;

		const status = entered === '' ? 'over' : await checkGame(entered);
		if (status === 'unreachable') {
			errorMessage = m.cannot_connect();
		} else if (status === 'on') {
			// Going to the page we are already on would do nothing.
			if (entered === code) {
				location.reload();
			} else {
				await goto(resolve(localizeHref(`/play?code=${encodeURIComponent(entered)}`)));
			}
			return;
		} else {
			errorMessage = m.code_not_exist();
		}

		sending = false;
	}
</script>

<EntryForm title={m.play_title()} action={m.join()} {sending} {errorMessage} onsubmit={submit}>
	<Textfield
		id="code"
		placeholder={m.game_code()}
		required={true}
		disabled={sending}
		showInvalid={false}
		bind:value={gameCode}
		textTransform="uppercase"
		inputmode="numeric"
	/>
</EntryForm>
