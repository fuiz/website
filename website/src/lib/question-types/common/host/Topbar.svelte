<script lang="ts">
	import { onDestroy } from 'svelte';
	import Modal from '$lib/feedback/Modal.svelte';
	import { rememberMusic } from '$lib/gameOptions';
	import { formatNumber } from '$lib/language/numbers';
	import Fullscreen from '$lib/layout/Fullscreen.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';
	import DarkModeSwitcher from '$lib/ui/DarkModeSwitcher.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import LanguageSwitcher from '$lib/ui/LanguageSwitcher.svelte';
	import StatedIconButton from '$lib/ui/StatedIconButton.svelte';
	import SwitchTrack from '$lib/ui/SwitchTrack.svelte';
	import Check from '~icons/ui/check';
	import LockOutline from '~icons/ui/locked';
	import Pause from '~icons/ui/pause';
	import GroupsOutline from '~icons/ui/people';
	import PlayArrow from '~icons/ui/play';
	import SkipNext from '~icons/ui/skip';
	import VolumeOffOutline from '~icons/ui/sound-off';
	import VolumeUpOutline from '~icons/ui/sound-on';
	import Groups3Outline from '~icons/ui/team-list';
	import LockOpenRightOutline from '~icons/ui/unlocked';
	import ExitFuiz from './ExitFuiz.svelte';
	import PlayersDialog from './PlayersDialog.svelte';
	import {
		type BindableGameInfo,
		getHostAutoAdvance,
		getHostResponses,
		getHostTeamRosters,
		type ResponseSummary,
		type SharedGameInfo
	} from './types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		onnext,
		onlock,
		responses = undefined,
		extraControls
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		onnext?: () => void;
		onlock?: (locked: boolean) => void;
		/** How many have answered, kept out of the slide itself so the question
		 *  and its results own the screen. */
		responses?: ResponseSummary;
		extraControls?: import('svelte').Snippet;
	} = $props();

	let responsesModal = $state<Modal>();
	let playersDialog = $state<PlayersDialog>();

	// Absent outside a live game. Any screen with a topbar is past team formation.
	const teamRosters = getHostTeamRosters();

	// Absent outside a live game (the component gallery), where there is no
	// server to advance anything.
	const autoAdvance = getHostAutoAdvance();

	/** The running countdown, as a CSS animation already part-way through. */
	let countdown = $derived.by(() => {
		const countdown = autoAdvance?.countdown;
		if (!countdown) return undefined;
		const elapsed = countdown.delay - Math.max(0, countdown.endsAt - performance.now());
		return { ...countdown, elapsed };
	});

	// Absent outside a live game (the component gallery), where the aggregate is
	// all there is.
	const hostResponses = getHostResponses();

	/** Every player's own answer, once the server has replied. */
	let players = $derived(hostResponses?.list);

	// Only a live game can name who answered. Everywhere else the count is worth
	// showing but there is nothing to open, and opening it on the aggregate
	// would only repeat the chart already on the slide behind it.
	let openable = $derived(hostResponses !== undefined);

	let reading = $state(false);
	let asking: ReturnType<typeof setTimeout> | undefined;

	/** The list keeps up with new answers while it is open, but asks for them no more often. */
	const ASK_MS = 1000;

	$effect(() => {
		void responses?.count;
		if (!reading) return;
		asking ??= setTimeout(() => {
			asking = undefined;
			if (reading) hostResponses?.request();
		}, ASK_MS);
	});

	onDestroy(() => clearTimeout(asking));

	function openResponses() {
		// Asked for on open, so the largest payload of the game only crosses the
		// wire when someone actually wants to read it.
		hostResponses?.request();
		responsesModal?.open();
		reading = true;
	}
</script>

<header class="topbar">
	<div class="start">
		<ExitFuiz />
		<div class="slide-index">
			{m.slide_index({
				index: gameInfo.questionIndex + 1,
				total: gameInfo.questionTotalCount
			})}
		</div>
	</div>
	<div class="game-code">
		{m.game_code_display({
			code: gameInfo.gameCode
		})}
	</div>
	<div class="controls">
		{#if responses}
			{#if openable}
				<button type="button" class="responses" data-keep="count" data-appear onclick={openResponses} title={m.answered_count()} aria-label="{m.answered_count()}: {formatNumber(responses.count)}">
					<Check height="1em" />
					<span>{formatNumber(responses.count)}</span>
				</button>
			{:else}
				<div class="responses static" data-keep="count" data-appear title={m.answered_count()}>
					<Check height="1em" />
					<span>{formatNumber(responses.count)}</span>
				</div>
			{/if}
		{/if}
		{#if teamRosters}
			<IconButton
				alt={teamRosters.enabled ? m.view_teams() : m.number_of_players()}
				onclick={() => playersDialog?.open()}
			>
				{#if teamRosters.enabled}<Groups3Outline />{:else}<GroupsOutline />{/if}
			</IconButton>
		{/if}
		{#if extraControls}
			{@render extraControls()}
		{/if}
		{#if autoAdvance}
			<SwitchTrack
				bind:checked={autoAdvance.running}
				label={m.auto_advance()}
				onIcon={PlayArrow}
				offIcon={Pause}
			/>
		{/if}
		<span class="skip" data-next>
			<IconButton alt={m.skip()} onclick={onnext} disabled={gameInfo.nextDisabled}><SkipNext/></IconButton>
			{#if countdown}
				{#key countdown}
					<svg class="countdown" viewBox="0 0 24 24" aria-hidden="true">
						<circle
							cx="12"
							cy="12"
							r="6"
							pathLength="1"
							style:animation-duration="{countdown.delay}ms"
							style:animation-delay="-{countdown.elapsed}ms"
						/>
					</svg>
				{/key}
			{/if}
		</span>
		<StatedIconButton
			icons={[
				{ component: LockOpenRightOutline, alt: m.lock_game() },
				{ component: LockOutline, alt: m.unlock_game() }
			]}
			bind:state={bindableGameInfo.locked}
			onchange={onlock}
		/>
		<LanguageSwitcher id="topbar" />
		<DarkModeSwitcher />
		<StatedIconButton
			icons={[
				{ component: VolumeOffOutline, alt: m.turn_on_music() },
				{ component: VolumeUpOutline, alt: m.mute_music() }
			]}
			bind:state={bindableGameInfo.volumeOn}
			onchange={hostResponses && rememberMusic}
		/>
		<!-- The whole page, not this one screen, which is gone at the next slide. -->
		<Fullscreen />
	</div>
</header>

<PlayersDialog bind:this={playersDialog} />

<Modal
	bind:this={responsesModal}
	width="min(46ch, calc(100vw - var(--safe-x) - 2em))"
	labelledby="responses-title"
	onclose={() => {
		reading = false;
	}}
>
	<h2 id="responses-title" class="modal-title">{m.responses()}</h2>
	{#if !players}
		<div class="empty">{m.loading_responses()}</div>
	{:else if players.length === 0}
		<div class="empty">{m.no_responses()}</div>
	{:else}
		<!-- What each player actually said. -->
		<div class="responses-list">
			{#each players as player, index (index)}
				<div class="player-row">
					<span class="player-name"><bdi>{player.name}</bdi></span>
					<span class="player-answer"><bdi><Formatted text={player.answer} compact /></bdi></span>
				</div>
			{/each}
		</div>
	{/if}
</Modal>

<style>
	.skip {
		position: relative;
		display: flex;
		/* Keeps the pie's negative z-index behind the button, not the page. */
		isolation: isolate;
	}

	/* A pie behind "Skip" that fills in as the automatic advance approaches. */
	.countdown {
		position: absolute;
		inset: calc(var(--icon-pad, 0em) - 0.15em);
		z-index: -1;
		pointer-events: none;
		rotate: -90deg;
	}

	/* A stroke as wide as the circle's diameter paints a pie slice. */
	.countdown circle {
		fill: none;
		stroke: currentColor;
		stroke-opacity: 0.25;
		stroke-width: 12;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		animation-name: countdown;
		animation-timing-function: linear;
		animation-fill-mode: forwards;
	}

	@keyframes countdown {
		to {
			stroke-dashoffset: 0;
		}
	}

	/* A floating pill over the slide, inset from the edges. */
	.topbar {
		display: flex;
		box-sizing: border-box;
		margin: 0.5em;
		background: var(--surface-container);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 999px;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
		/* The start side matches the top and bottom, so the pill-shaped exit button sits
		   concentric with the bar's rounded end. The end side leaves room for the square
		   icon buttons to clear the curve. */
		padding-block: 0.2em;
		padding-inline: 0.2em 0.6em;
		line-height: 1em;
		align-items: center;
		gap: 10px;
		row-gap: 10px;
		justify-content: center;
		flex-wrap: wrap;
		position: relative;
		z-index: 1;
	}

	.start {
		display: contents;
	}

	/* The code sits in the middle of the bar, and stays there as controls come and go. */
	@media only screen and (min-width: 901px) {
		.topbar {
			display: grid;
			/* Larger on a projector, for the code, but less so than the slide. */
			font-size: clamp(1em, min(1.17cqw, 2.08cqh), 3em);
			grid-template-columns: 1fr auto 1fr;
		}

		.start {
			display: flex;
			align-self: stretch;
			align-items: center;
			gap: 10px;
		}

		.controls {
			justify-self: end;
		}
	}

	/* On a narrow screen the bar wraps onto two rows, which a pill can't hold. */
	@media only screen and (max-width: 900px) {
		.topbar {
			margin: 0;
			border-radius: 0;
			box-shadow: none;
			background: var(--surface-container-low);
			/* In line with the timer below, border included */
			padding-inline: calc(0.4em - 1px);
		}

		/* A bar from edge to edge, also around a phone's camera */
		.topbar::before {
			content: '';
			position: absolute;
			z-index: -1;
			inset: calc(var(--beyond, 0) * -1 * var(--safe-top)) calc(var(--beyond, 0) * -1 * var(--safe-right))
				0 calc(var(--beyond, 0) * -1 * var(--safe-left));
			background: inherit;
		}
	}

	/* A tablet has just the width for one row, a little smaller. */
	@media only screen and (min-width: 701px) and (max-width: 900px) {
		.topbar {
			flex-wrap: nowrap;
			font-size: min(1em, 1.95vw);
			padding-inline: calc(0.5em - 1px);
			gap: 6px;
		}

		.controls {
			flex: none;
			gap: 0.1em;
			/* Room for a finger. */
			--icon-pad: 0.2em;
		}
	}

	/* Fills the bar's height, so its gap to the rounded end matches the padding whatever
	   else in the bar sets that height. */
	.start > :global(.exit-fuiz) {
		align-self: stretch;
	}

	.slide-index {
		display: flex;
		padding: 0.3em 0.4em;
		gap: 2px;
		align-items: center;
		font-family: var(--alternative-font);
		font-weight: 800;
	}

	.game-code {
		flex: 100;
		justify-content: center;
		display: flex;
		gap: 1ch;
		align-items: baseline;
		white-space: nowrap;
		font-family: var(--alternative-font);
		font-weight: 800;
	}

	/* Sits with the controls rather than in the slide: the count matters to the
	   host, not to the room reading the question. */
	.responses {
		appearance: none;
		font: inherit;
		font-family: var(--alternative-font);
		font-weight: 600;
		display: inline-flex;
		align-items: center;
		gap: 0.25em;
		/* Same height as the icon buttons beside it, so the bar keeps its height. */
		box-sizing: border-box;
		height: max(24px, 1.2em);
		padding: 0 0.5em;
		border-radius: 0.4em;
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		background: color-mix(in srgb, var(--on-surface) 8%, transparent);
		color: inherit;
		white-space: nowrap;
	}

	/* Room for a class, so the buttons beside it stay put while answers come in. */
	.responses span {
		min-width: 2ch;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	button.responses {
		cursor: pointer;
	}

	button.responses:hover {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	button.responses:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}

	.modal-title {
		font-family: var(--alternative-font);
		margin: 0 0 0.7em;
		font-size: 1.25em;
		/* The room above it is the dialog's own, as at the sides */
		text-box: trim-start cap alphabetic;
	}

	.responses-list {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
	}

	.player-row {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		gap: 0.8em;
		align-items: baseline;
		padding: 0.15em 0;
		border-bottom: 1px solid color-mix(in srgb, var(--on-surface) 10%, transparent);
	}

	.player-name {
		font-family: var(--alternative-font);
		font-weight: 800;
		overflow-wrap: anywhere;
	}

	.player-answer {
		overflow-wrap: anywhere;
	}

	.empty {
		opacity: 0.65;
		padding: 0.6em 0;
		text-align: center;
	}

	.controls {
		flex: 1;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.2em;
		padding: 0.2em;
	}

	/* With width to spare, the switch and its neighbours stand apart. */
	@media (min-width: 1200px) {
		.controls {
			gap: 0.35em;
		}
	}

	/* On a row of its own */
	@media (max-width: 700px) {
		.controls {
			padding-inline: 0;
		}
	}

	@media (max-width: 600px) {
		/* No width for the name beside the answer. */
		.player-row {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}

		.topbar {
			font-size: 1.25em;
			padding-inline: calc(0.4em / 1.25 - 1px);
		}

		/* On one line with the exit button, whatever the digits. */
		.slide-index,
		.game-code {
			font-size: min(1em, 4.1vw);
			font-variant-numeric: tabular-nums;
		}

		/* Spread across the row, but down to a small gap before anything is cut off. */
		.controls {
			/* A team game has two more of them, which only fit a size down. */
			font-size: min(1em, 4.4vw);
			gap: 0;
			/* Room for a finger. */
			--icon-pad: 0.3em;
			max-width: 100%;
			box-sizing: border-box;
		}
	}
</style>
