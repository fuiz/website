<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { checkGame, readGameCode } from '$lib/game/connection';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import Textfield from '$lib/ui/Textfield.svelte';
	import EntryForm from './EntryForm.svelte';

	let {
		code = undefined,
		left = '',
		problem = '',
		joining = false
	}: {
		/** The game that was tried, for the player to correct or try again. */
		code?: string;
		/** A game just come out of, to go back into. */
		left?: string;
		/** Why they are not in it. */
		problem?: string;
		/** Whether the code was right, and the game is about to take over from this form. */
		joining?: boolean;
	} = $props();

	let sending = $derived(joining);
	// Going back to an earlier code, the form stays, and the code in it is that one again.
	let gameCode = $derived(code ?? left);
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
				// The form stays, and with the focus so does a phone's keyboard
				await goto(resolve(localizeHref(`/play?code=${encodeURIComponent(entered)}`)), {
					keepFocus: true
				});
			}
			return;
		} else {
			errorMessage = m.code_not_exist();
		}

		sending = false;
	}
</script>

<EntryForm title={m.play_title()} action={m.join()} {sending} {errorMessage} focus={joining} leaves={code !== undefined} onsubmit={submit}>
	<Textfield
		id="code"
		placeholder={m.game_code()}
		centered
		required={true}
		disabled={false}
		readonly={sending}
		showInvalid={false}
		bind:value={gameCode}
		textTransform="uppercase"
		inputmode="numeric"
	/>
	{#snippet help()}
		{#if errorMessage === m.code_not_exist()}
			<HelpLink to="/help/join">{m.help_with_joining()}</HelpLink>
		{/if}
	{/snippet}
</EntryForm>
