<script module lang="ts">
	// Every game screen mounts its own topbar, so the last score shown is kept
	// here for the next screen to count up from.
	let lastShown: { gameCode: string | undefined; score: number } | undefined;

	/** The score the last screen of this game showed, before this one's topbar takes over. */
	function previousScore(gameCode: string | undefined): number | undefined {
		return lastShown?.gameCode === gameCode ? lastShown?.score : undefined;
	}
</script>

<script lang="ts">
	import { getContext } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import Modal from '$lib/feedback/Modal.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import Counter from '$lib/ui/Counter.svelte';
	import DarkModeSwitcher from '$lib/ui/DarkModeSwitcher.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import LanguageSwitcher from '$lib/ui/LanguageSwitcher.svelte';
	import { theme } from '$lib/ui/theme.svelte';
	import SettingsOutline from '~icons/material-symbols/settings-outline';
	import SportsScore from '~icons/material-symbols/sports-score';

	let {
		name,
		score = undefined
	}: {
		name: string;
		score?: number;
	} = $props();

	let gameCodeGetter = getContext<(() => string) | undefined>('gameCode');
	let gameCode = $derived(gameCodeGetter?.());

	// A game of only polls has no points to count, and others keep them to themselves.
	const hasPoints = getContext<(() => boolean) | undefined>('hasPoints');
	let showScore = $derived(score !== undefined && (hasPoints?.() ?? true));

	// svelte-ignore state_referenced_locally
	const scoreFrom = previousScore(gameCode);

	$effect(() => {
		if (score !== undefined) lastShown = { gameCode, score };
	});

	let modal = $state<Modal>();
	let exitDialog = $state<ConfirmationDialog>();

	function confirmExit() {
		modal?.close();
		exitDialog?.open();
	}
</script>

<header class="topbar">
	<div class="name">
		<bdi data-keep={`name:${name}`}>{name}</bdi>
	</div>
	{#if score !== undefined && showScore}
		<div class="score">
			<div class="score-value" data-keep="score">
				<Counter
					value={score}
					from={scoreFrom}
					duration={prefersReducedMotion.current ? 0 : 900}
					delay={prefersReducedMotion.current ? 0 : 120}
				/>
			</div>
			<SportsScore height="1.25em" title={m.points()} />
		</div>
	{/if}
	<IconButton alt={m.options()} onclick={() => modal?.open()} padding="0.35em">
		<SettingsOutline height="1.25em" />
	</IconButton>
</header>

<Modal bind:this={modal} label={m.options()}>
	<div class="dialog-content">
		{#if gameCode}
			<div class="row">
				<div class="label">{m.game_code()}</div>
				<div class="code">{gameCode}</div>
			</div>
		{/if}
		<div class="row">
			<div class="label">{m.language()}</div>
			<LanguageSwitcher id="topbar-settings-lang" up={true} />
		</div>
		<div class="row">
			<div class="label">{theme.current === 'dark' ? m.switch_light() : m.switch_dark()}</div>
			<DarkModeSwitcher />
		</div>
		<FancyButton onclick={confirmExit}>
			<div class="leave-label">{m.exit()}</div>
		</FancyButton>
	</div>
</Modal>

<ConfirmationDialog
	bind:this={exitDialog}
	title={m.leave_game()}
	message=""
	confirmText={m.exit()}
	onConfirm={() => goto(resolve(localizeHref('/')))}
/>

<style>
	.topbar {
		display: flex;
		padding: 0.2em 0.4em;
		align-items: center;
		gap: 0.4em;
		box-sizing: border-box;
		position: relative;
		z-index: 1;
	}

	.name {
		display: flex;
		padding: 0.2em;
		font-family: var(--alternative-font);
		overflow-wrap: anywhere;
		box-sizing: border-box;
		flex: 1;
	}

	.score {
		font-weight: bold;
		display: flex;
		gap: 3px;
		padding: 0.2em;
		box-sizing: border-box;
		align-items: center;
	}

	/* Even-width digits, so the score doesn't jitter as it counts. */
	.score-value {
		font-family: var(--alternative-font);
		font-variant-numeric: tabular-nums;
	}

	.dialog-content {
		display: flex;
		flex-direction: column;
		gap: 0.75em;
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
		--icon-pad: 0.35em;
	}

	.label {
		font-weight: bold;
	}

	.code {
		font-family: var(--alternative-font);
		font-size: 1.25em;
		text-transform: uppercase;
	}

	.leave-label {
		padding: 0.25em 1em;
	}
</style>
