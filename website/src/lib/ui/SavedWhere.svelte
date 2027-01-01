<script lang="ts">
	import { online } from 'svelte/reactivity/window';
	import { howToInstall, onlyHere } from '$lib/browser/browserStorage';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { Database } from '$lib/storage';
	import Browser from '~icons/ui/browser';
	import CloudDone from '~icons/ui/cloud-check';
	import CloudOff from '~icons/ui/cloud-off';
	import CloudSync from '~icons/ui/cloud-sync';
	import CloudUp from '~icons/ui/cloud-up';
	import QuietButton from './QuietButton.svelte';

	/** Where the quizzes are kept, and the way to have them backed up. */
	let {
		db,
		asking = false,
		syncing = false,
		syncFailed = false,
		signedOut = false,
		onsync
	}: {
		db: Database | undefined;
		/** Whether there is a backup isn't known yet, so nothing is said that may be wrong */
		asking?: boolean;
		syncing?: boolean;
		syncFailed?: boolean;
		signedOut?: boolean;
		onsync?: () => void;
	} = $props();

	let backup = $derived(db?.remote);
	let backups = $derived(db?.backups ?? []);
	/** Such as "Google Drive or OneDrive" */
	let anyOf = $derived(
		backups.length > 1
			? m.either_backup({ one: backups[0].displayName, other: backups[1].displayName })
			: (backups[0]?.displayName ?? '')
	);

	const here = () => window.location.pathname + window.location.search;

	let explanation = $state<ConfirmationDialog>();
	let logoutDialog = $state<ConfirmationDialog>();
</script>

{#snippet installing()}
	{const how = $derived(howToInstall())}
	{#if how}
		<span class="link"><HelpLink to={how}>{m.install_as_app()}</HelpLink></span>
	{/if}
{/snippet}

<div class={['saved', { asking: asking && online.current !== false }]} role={syncFailed && online.current !== false ? 'alert' : undefined}>
	{#if online.current === false}
		<!-- Whether there is a backup can't be asked now -->
		<span class="icon" aria-hidden="true"><CloudOff /></span>
		<p>
			<strong>{m.offline()}</strong>
			<span class="detail matters">{m.offline_quizzes()}</span>
		</p>
	{:else if asking}
		<!-- Only its place -->
	{:else if backup}
		<span class={['icon', { failed: syncFailed, syncing }]} aria-hidden="true">
			{#if syncFailed}<CloudOff />{:else if syncing}<CloudSync />{:else}<CloudDone />{/if}
		</span>
		<p class={{ failed: syncFailed }}>
			{#if syncFailed}
				{(signedOut ? m.backup_signed_out : m.backup_failed)({ provider: backup.displayName })}
			{:else if syncing}
				{m.syncing()}
			{:else}
				{m.backed_up_to({ provider: backup.displayName })}
			{/if}
		</p>
		{#if !syncFailed && !syncing}{@render installing()}{/if}
		{#if syncFailed}
			<div class="action">
				{#if signedOut}
					<QuietButton onclick={() => backup?.login(here())}>{m.log_in_again()}</QuietButton>
				{:else}
					<QuietButton onclick={onsync}>{m.retry()}</QuietButton>
				{/if}
			</div>
		{/if}
		{#if !signedOut}
			<button type="button" class="log-out" onclick={() => logoutDialog?.open()}>{m.log_out()}</button>
		{/if}
	{:else}
		{const { title, detail, matters, canBeDeleted } = $derived(onlyHere())}
		<span class="icon" aria-hidden="true"><Browser /></span>
		<p>
			<strong>{title}</strong>
			<span class={['detail', { matters }]}>
				{detail}
			</span>
			{#if canBeDeleted}
				<span class="links">
					<span class="link">
						<HelpLink to="/help/saving#when-safari-deletes-your-quizzes">{m.why_deleted()}</HelpLink>
					</span>
					{@render installing()}
				</span>
			{/if}
		</p>
		{#if backups.length}
			<div class="action">
				<QuietButton onclick={() => explanation?.open()}>
					<CloudUp height="1.2em" width="1.2em" aria-hidden="true" />
					{m.backup_to({ provider: anyOf })}
				</QuietButton>
			</div>
		{/if}
	{/if}
</div>

<ConfirmationDialog
	bind:this={explanation}
	title={m.backup_to({ provider: anyOf })}
	message={m.backup_detail({ provider: anyOf })}
	choices={backups.map((one) => ({
		text: backups.length > 1 ? one.displayName : m.continue_to({ name: one.displayName }),
		onchoose: () => one.login(here())
	}))}
/>
<ConfirmationDialog
	bind:this={logoutDialog}
	title={m.log_out_confirm_title()}
	message={m.log_out_confirm_message()}
	choices={[{ text: m.log_out(), onchoose: () => backup?.logout(here()) }]}
/>

<style>
	.saved {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.7em;
		min-height: 3.6em;
		padding-block: 0.5em;
		padding-inline: 0.9em 0.6em;
		border-radius: 0.7em;
		/* As on a card, so that the button on it stands out in the dark too */
		--surface-container-high: var(--on-raised-fill);
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
		line-height: 1.35;
	}

	.asking {
		visibility: hidden;
	}

	.icon {
		flex: none;
		display: flex;
		font-size: 1.5em;
	}

	.syncing {
		animation: pulse 1.4s ease-in-out infinite;
	}

	@keyframes pulse {
		50% {
			opacity: 0.4;
		}
	}

	p {
		flex: 1;
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}

	strong {
		display: block;
		font-weight: 600;
	}

	.detail {
		display: block;
		font-size: 0.9em;
		color: var(--on-surface-variant);
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1em;
	}

	.link {
		flex: none;
		max-width: 100%;
		font-size: 0.9em;
		color: var(--on-surface-variant);
	}

	.failed {
		color: var(--danger);
	}

	.action {
		flex: none;
		font-size: 0.95em;
		white-space: nowrap;
	}

	.log-out {
		flex: none;
		padding: 0.4em 0.5em;
		border: none;
		border-radius: 0.4em;
		background: none;
		color: var(--on-surface-variant);
		font: inherit;
		font-size: 0.9em;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		cursor: pointer;
	}

	.log-out:hover {
		color: inherit;
	}

	.log-out:focus-visible {
		outline: 2px solid var(--on-surface);
	}

	@media (width <= 43.75rem) {
		.saved {
			flex-wrap: wrap;
			gap: 0.5em 0.7em;
			padding: 0.7em 0.8em;
		}

		/* What it comes down to has to do, or it would push the quizzes off the screen */
		.detail:not(.matters) {
			display: none;
		}

		/* Beside the icon, and the button on a line of its own */
		p {
			flex-basis: calc(100% - 3em);
		}

		.saved:not(:has(.action)) p {
			flex-basis: 0;
		}

		/* Under all of it, where the words start */
		.saved > .link {
			order: 1;
			box-sizing: border-box;
			flex-basis: 100%;
			padding-inline-start: 2.78em;
		}

		/* The longest translations take a second line */
		.action {
			flex: 1;
			white-space: normal;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.syncing {
			animation: none;
		}
	}
</style>
