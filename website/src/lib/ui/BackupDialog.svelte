<script lang="ts">
	import type { Component } from 'svelte';
	import type { SvelteHTMLElements } from 'svelte/elements';
	import Modal from '$lib/feedback/Modal.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { Backup } from '$lib/storage/backup';
	import { googleDrive, oneDrive } from '$lib/storage/cloudBackup';
	import GoogleDrive from '~icons/custom/google-drive';
	import OneDrive from '~icons/custom/onedrive';
	import ChevronRight from '~icons/ui/chevron-right';
	import Card from './Card.svelte';

	/** Says what a backup does, and goes to log in to the one they choose. */
	let { backups }: { backups: Backup[] } = $props();

	const id = $props.id();

	const logos = new Map<Backup, Component<SvelteHTMLElements['svg']>>([
		[googleDrive, GoogleDrive],
		[oneDrive, OneDrive]
	]);

	let modal = $state<Modal>();

	export function open() {
		modal?.open();
	}

	function choose(backup: Backup) {
		modal?.close();
		backup.login(window.location.pathname + window.location.search);
	}
</script>

<Modal bind:this={modal} labelledby="{id}-title">
	<h2 id="{id}-title">{m.back_up_quizzes()}</h2>
	<p>{m.backup_detail()}</p>
	<ul>
		{#each backups as backup (backup.displayName)}
			{const Logo = $derived(logos.get(backup))}
			<li>
				<Card class="backup-choice" onclick={() => choose(backup)}>
					<span class="logo" aria-hidden="true"><Logo width="100%" height="100%" /></span>
					<span class="name">{backup.displayName}</span>
					<span class="chevron" aria-hidden="true"><ChevronRight /></span>
				</Card>
			</li>
		{/each}
	</ul>
	<button type="button" class="cancel" onclick={() => modal?.close()}>{m.cancel()}</button>
</Modal>

<style>
	h2 {
		margin: 0 0 0.7em;
		font-family: var(--alternative-font);
		font-size: 1.25em;
		text-box: trim-start cap alphabetic;
	}

	p {
		margin: 0 0 1.2em;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		margin: 0 0 0.8em;
		padding: 0;
		list-style: none;
	}

	li > :global(.backup-choice) {
		flex-direction: row;
		align-items: center;
		gap: 0.8em;
		width: 100%;
	}

	.logo {
		flex: none;
		display: flex;
		width: 2em;
		height: 2em;
	}

	.name {
		flex: 1;
	}

	.chevron {
		display: flex;
		color: var(--on-surface-variant);
	}

	.chevron:dir(rtl) {
		scale: -1 1;
	}

	/* Quieter than the choices */
	.cancel {
		display: block;
		/* Its own padding is part of the room below it */
		margin: 0 auto -0.5em;
		padding: 0.5em 1em;
		border: none;
		border-radius: 0.4em;
		background: none;
		color: var(--on-surface-variant);
		font: inherit;
		cursor: pointer;
	}

	.cancel:hover {
		color: inherit;
	}

	.cancel:focus-visible {
		outline: 2px solid var(--on-surface);
	}
</style>
