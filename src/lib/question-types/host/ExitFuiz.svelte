<script lang="ts">
	import { getContext } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import FuizIcon from '~icons/custom/icon';
	import { HOST_END, type HostEnd } from './types';

	const end = getContext<HostEnd | undefined>(HOST_END);
	const leave = () => goto(resolve(localizeHref('/create')));

	let exitDialog = $state<ConfirmationDialog>();
</script>

<button class="exit-fuiz" onclick={() => exitDialog?.open()}>
	<FuizIcon height="1em" width="1em" title={m.exit()} />
	<!-- i18n-ignore -->
	<div>fuiz</div>
</button>

<ConfirmationDialog
	bind:this={exitDialog}
	title={m.end_fuiz()}
	message={m.end_fuiz_detail()}
	confirmText={m.end()}
	onConfirm={() => (end ? end(leave) : leave())}
/>

<style>
	.exit-fuiz {
		cursor: pointer;
		appearance: none;
		display: flex;
		padding: 0.3em 0.4em;
		gap: 2px;
		align-items: center;
		line-height: 1em;
		font-size: inherit;
		font-family: var(--alternative-font);
		background: var(--on-surface);
		color: var(--surface);
		border: none;
		border-radius: 100px;
	}

	/* The logo has room around it in its own picture */
	.exit-fuiz > :global(svg) {
		margin-inline-start: -0.15em;
	}
</style>
