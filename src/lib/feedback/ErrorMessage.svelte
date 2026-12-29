<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';

	import WarningOutlineRounded from '~icons/material-symbols/warning-outline-rounded';
	import Message from './Message.svelte';

	let {
		errorMessage,
		fix
	}: {
		errorMessage: string | string[];
		/** Where to go to fix the problem, with what the link says */
		fix?: { label: string; href: string };
	} = $props();
</script>

<Message
	message={errorMessage}
	background="var(--danger-container)"
	color="var(--on-danger-container)"
>
	{#snippet icon()}
		<WarningOutlineRounded height="1.2em" title={m.error_alt()} />
	{/snippet}
	{#snippet action()}
		{#if fix}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass a resolved href -->
			<a class="fix" href={fix.href}>{fix.label}</a>
		{/if}
	{/snippet}
</Message>

<style>
	.fix {
		flex-shrink: 0;
		padding: 0.2em 0.7em;
		border: 1px solid currentColor;
		border-radius: 0.5em;
		color: inherit;
		text-decoration: none;
		white-space: nowrap;
		transition: background-color var(--quick) var(--ease-out);
	}

	.fix:where(:hover, :focus-visible) {
		background: color-mix(in srgb, currentColor 15%, transparent);
	}

	.fix:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
</style>
