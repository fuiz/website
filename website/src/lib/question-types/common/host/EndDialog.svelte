<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { getHostEnd } from './types';

	/** Asks whether to end the game, and does. */
	let { message }: { message: string } = $props();

	const end = getHostEnd();
	const leave = () => goto(resolve(localizeHref('/create')));

	let dialog = $state<ConfirmationDialog>();

	export const open = () => dialog?.open();
</script>

<ConfirmationDialog
	bind:this={dialog}
	title={m.end_fuiz()}
	{message}
	choices={[{ text: m.end(), onchoose: () => (end ? end(leave) : leave()) }]}
/>
