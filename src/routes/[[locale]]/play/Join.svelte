<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { env } from '$env/dynamic/public';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import Textfield from '$lib/ui/Textfield.svelte';
	import { bring } from '$lib/util';
	import EntryForm from './EntryForm.svelte';

	let {
		code = undefined,
		problem = ''
	}: {
		/** The game that was tried, for the player to correct or try again. */
		code?: string;
		/** Why they are not in it. */
		problem?: string;
	} = $props();

	let sending = $state(false);
	// svelte-ignore state_referenced_locally
	let gameCode = $state(code ?? '');
	// svelte-ignore state_referenced_locally
	let errorMessage = $state(problem);

	async function submit() {
		const entered = gameCode.trim().toUpperCase();
		sending = true;

		const res = await bring(env.PUBLIC_BACKEND_URL + '/alive/' + encodeURIComponent(entered), {
			method: 'GET',
			mode: 'cors'
		});
		// A server that is restarting or overloaded says nothing about the code
		if (res === undefined || res.status >= 500 || res.status === 429) {
			errorMessage = m.cannot_connect();
		} else if ((await res.text()) === 'true') {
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
