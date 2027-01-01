<script lang="ts">
	import { online } from 'svelte/reactivity/window';
	import { onlyHere } from '$lib/browser/browserStorage';
	import * as m from '$lib/paraglide/messages.js';
	import type { Database } from '$lib/storage';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Browser from '~icons/ui/browser';
	import CloudDone from '~icons/ui/cloud-check';
	import CloudOff from '~icons/ui/cloud-off';
	import CloudSync from '~icons/ui/cloud-sync';
	import Warning from '~icons/ui/warning';
	import type { SaveState } from './saveState';

	/** Says where the changes are, and more about it when pressed. */
	let {
		state: now,
		db,
		onretry
	}: {
		state: SaveState | undefined;
		db: Database;
		/** Tries the backup again */
		onretry: () => void;
	} = $props();

	let provider = $derived(db.remote?.displayName ?? '');
	let Icon = $derived(
		now === 'unsaved'
			? Warning
			: now === 'saving'
				? CloudSync
				: now === 'backedUp'
					? CloudDone
					: now === 'here'
						? Browser
						: CloudOff
	);

	function label(state: SaveState) {
		switch (state) {
			case 'unsaved':
				return m.not_saved();
			case 'saving':
				return m.saving();
			case 'here':
				return m.saved_here();
			case 'backedUp':
				return m.saved_to({ provider });
			default:
				return m.saved_only_here();
		}
	}

	function explanation(state: SaveState) {
		switch (state) {
			case 'unsaved':
				return m.changes_not_saved();
			case 'saving':
				return m.saving();
			case 'here': {
				if (online.current === false) return `${m.offline()}. ${m.offline_quizzes()}`;
				const { title, detail } = onlyHere();
				return `${title}. ${detail}`;
			}
			case 'backedUp':
				return m.saved_everywhere({ provider });
			case 'signedOut':
				return m.backup_signed_out({ provider });
			default:
				return m.backup_failed({ provider });
		}
	}

	/** Said the same way, whatever kept it from the backup */
	let shown = $derived(now === 'signedOut' ? 'notBackedUp' : now);
	let possible = $derived<SaveState[]>([
		'saving',
		'unsaved',
		...(db.remote ? (['backedUp', 'notBackedUp'] as const) : (['here'] as const))
	]);

	let isWrong = $derived(now === 'unsaved' || now === 'notBackedUp' || now === 'signedOut');

	function logIn() {
		db.availableProviders
			.find(({ provider }) => provider.name === db.remote?.name)
			?.provider.login(window.location.pathname + window.location.search);
	}
</script>

<button
	type="button"
	class={['note', { wrong: isWrong, unknown: !now }]}
	popovertarget="save-note"
>
	<Icon height="1.25em" width="1.25em" aria-hidden="true" />
	<!-- As wide as the longest it can say, or the title beside it would move while it is typed -->
	<span class="label">
		{#each possible as state (state)}
			<span class={{ other: state !== shown }}>{label(state)}</span>
		{/each}
	</span>
</button>
{#if now}
	<div id="save-note" popover="auto" class="floating">
		<p>{explanation(now)}</p>
		{#if now === 'signedOut'}
			<QuietButton onclick={logIn}>{m.log_in_again()}</QuietButton>
		{:else if now === 'notBackedUp'}
			<QuietButton onclick={onretry}>{m.retry()}</QuietButton>
		{/if}
	</div>
{/if}
<!-- Only what went wrong is read out by itself: the rest would be after every word typed -->
<span class="sr-only" role="status">{now && isWrong ? label(now) : ''}</span>

<style>
	.note {
		anchor-name: --save-note;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		padding: 0.35em 0.5em;
		border: none;
		border-radius: 0.5em;
		background: none;
		color: var(--on-surface-variant);
		font: inherit;
		font-size: 0.85em;
		font-weight: 400;
		white-space: nowrap;
		cursor: pointer;
	}

	.note:hover {
		background: var(--hover);
	}

	.note:focus-visible {
		outline: 2px solid var(--on-surface);
	}

	.unknown {
		visibility: hidden;
	}

	.label {
		display: grid;
		text-align: start;
	}

	.label > span {
		grid-area: 1 / 1;
	}

	.other {
		visibility: hidden;
	}

	.wrong {
		color: var(--danger);
	}

	.note > :global(svg) {
		flex: none;
	}

	#save-note {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		width: max-content;
		max-width: min(20em, 100vw - var(--safe-x) - 2em);
		padding: 0.8em 0.9em;
		position-anchor: --save-note;
		position-area: bottom span-right;
		position-try-fallbacks: flip-inline;
		margin: 0.4em 0;
		font-weight: 400;
		line-height: 1.4;
		white-space: normal;
	}

	#save-note:dir(rtl) {
		position-area: bottom span-left;
	}

	p {
		margin: 0;
		text-wrap: pretty;
	}

	p:not(:last-child) {
		margin-bottom: 0.6em;
	}

	/* The icon alone where the title needs the room; pressed, it says the rest */
	@media (max-width: 72em) {
		.label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.note {
			padding: 0.4em;
			font-size: 1em;
		}
	}

	/* Beside the arrow, with the buttons at the other end */
	@media (max-width: 40em) {
		.note {
			margin-inline-end: auto;
		}
	}
</style>
