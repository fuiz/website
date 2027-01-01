<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import {
		type AutoAdvanceStatus,
		type ClosingPodium,
		type Condition,
		HostSession,
		type HostUpdate,
		Past,
		type Presentation,
		Role
	} from '$lib/client';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import Reconnecting from '$lib/feedback/Reconnecting.svelte';
	import Announcer from '$lib/game/Announcer.svelte';
	import { provideCameBack } from '$lib/game/cameBack';
	import { keepAwake } from '$lib/game/keepAwake';
	import { connect, idKey, type LiveConnection, outdatedProblem } from '$lib/game/liveConnection';
	import { hasWinner } from '$lib/game/podium';
	import { musicWasOn, openGame } from '$lib/gameOptions';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import { setPresentation } from '$lib/presentation.svelte';
	import {
		type BindableGameInfo,
		setHostAutoAdvance,
		setHostEnd,
		setHostResponses,
		setHostTeamRosters,
		type TeamRoster
	} from '$lib/question-types/common/host/types';
	import { answersScreen, statisticsScreen } from '$lib/question-types/host';
	import InfoSlideContent from '$lib/question-types/info-slide/host/Content.svelte';
	import { getFuizOrigin } from '$lib/quiz/fuizOrigin';
	import { addIds } from '$lib/quiz/ids';
	import { remembered } from '$lib/remembered';
	import { toSorted } from '$lib/util';
	import { type AnswersSoFar, answersSoFar, gameResults } from './answersSoFar';
	import { responsesFrom, type Screen, screenFrom, standingsFrom } from './fromClient';
	import Leaderboard from './Leaderboard.svelte';
	import Podium from './Podium.svelte';
	import Question from './Question.svelte';
	import SlideAnnouncement from './SlideAnnouncement.svelte';
	import Summary from './Summary.svelte';
	import Waiting from './Waiting.svelte';

	let shown = $state.raw<Screen>();

	/** Follows the game: what each message means for the screen, and what to send back. */
	let session: HostSession | undefined;

	/** Names the screen the host is on, so a new one can be told from an update to this one. */
	let currentScreen = $state<string>();

	/** The slide whose results are up. */
	let resultsIndex = $derived(
		shown?.kind === 'Slide' && shown.slide.phase === 'Results' ? shown.index : undefined
	);

	/** Whether "Next" does anything: not in an empty lobby, nor a second time on one screen. */
	let canAdvance = $state(false);

	/** Whether a question has been finished, without which there are no results to end on. */
	let hasResults = false;

	/** Puts something else there, for when that can't be known any more. */
	function showInstead(next: Screen | undefined) {
		shown = next;
		currentScreen = next?.kind === 'Summary' ? 'Summary' : undefined;
	}

	// The podium still to be shown over the summary when the quiz ends on a slide with no
	// scores screen of its own, like a poll.
	let closingPodium = $state.raw<ClosingPodium | null>(null);

	// Who answered the current slide. Dropped whenever the slide changes so it
	// can never show stale names.
	let playerResponses = $state<{ name: string; answer: string }[]>();

	// Who is on each team. Unlike the responses above this is not slide-scoped,
	// so it survives an advance; it is re-fetched rather than patched, because
	// a member dropping raises no event the host could key an update off.
	let teamRosters = $state<TeamRoster[]>();
	let presentation = $state.raw<Presentation>();
	setPresentation(() => presentation);

	let teamMode = $state(false);
	let teamsFormed = $state(false);
	let formedAt = -Infinity;
	$effect(() => {
		if (teamsFormed) formedAt = performance.now();
	});
	let autoAdvance = $state<AutoAdvanceStatus>({ running: false, next: null });
	// When the latest countdown runs out, on the `performance.now()` clock. Taken
	// on arrival, so a topbar that mounts later still shows the time left.
	let autoAdvanceEndsAt = 0;

	// Every slide's answers, kept by slide index for the end-of-game response
	// log. The live list above can't serve this: it is cleared on each advance,
	// and the server only joins names to answers while the slide is still up.
	let capturedResponses = $state<AnswersSoFar>({});

	let timer = $state<number | null>(0);
	let initialTimer = $state<number | null>(0);

	// Counted from when it runs out, not by the tick: browsers hold ticks back while the
	// host has another tab open, and the clock would come back showing too much.
	let timerEndsAt = 0;
	const TICK_MS = 100;

	function startTimer(duration: number | null) {
		timer = duration;
		timerEndsAt = performance.now() + (duration ?? 0);
	}

	onMount(() => {
		const ticking = setInterval(() => {
			if (timer) timer = Math.max(0, timerEndsAt - performance.now());
		}, TICK_MS);
		return () => clearInterval(ticking);
	});

	onMount(keepAwake);

	$effect(() => openGame.set(code));

	let { code }: { code: string } = $props();

	let bindableGameInfo = $state<BindableGameInfo>({
		volumeOn: musicWasOn(),
		locked: false
	});

	let connection: LiveConnection | undefined;

	let reconnecting = $state(false);

	/** Whether loading the page again may bring the game back. */
	let retry = $state(false);

	// Tabs with the same game tell each other when they connect. Not every server hangs up on
	// the one left behind, which would then keep taking the game back.
	let tabs: BroadcastChannel | undefined;

	onMount(() => {
		tabs = new BroadcastChannel('host');
		tabs.onmessage = ({ data }) => {
			if (data === code) connection?.tell('TakenOver');
		};
		return () => tabs?.close();
	});

	// What had the focus loses it while nothing can be pressed.
	let focused: Element | null = null;

	$effect.pre(() => {
		if (reconnecting) {
			focused = document.activeElement;
			return;
		}
		const before = focused;
		focused = null;
		if (!(before instanceof HTMLElement) || before === document.body) return;
		tick().then(() => {
			if (document.activeElement === document.body) before.focus({ preventScroll: true });
		});
	});

	/** Shows the results of a game that is over, if this tab has them. */
	function showOver(problem: string) {
		retry = false;
		showInstead(gameResults.load(code) ?? { kind: 'Error', problem });
	}

	/** Shows how things are with the connection, or the game again once it is back. */
	function showCondition(condition: Condition) {
		reconnecting = condition === 'Reconnecting';
		if (condition === 'Fine' || condition === 'Reconnecting') return;
		retry = condition === 'Elsewhere' || (condition !== 'Locked' && 'Unreachable' in condition);
		if (condition === 'Elsewhere') {
			showInstead({ kind: 'Error', problem: m.hosting_in_other_tab() });
		} else if (condition === 'Locked') {
			showInstead({ kind: 'Error', problem: m.game_locked() });
		} else if ('Outdated' in condition) {
			showInstead({ kind: 'Error', problem: outdatedProblem(condition.Outdated.side) });
		} else if ('Unreachable' in condition) {
			const { joined } = condition.Unreachable;
			showInstead({ kind: 'Error', problem: joined ? m.connection_closed() : m.cannot_connect() });
		} else showOver(condition.Over.known ? m.game_ended() : m.code_not_exist());
	}

	function receive(text: string) {
		session ??= new HostSession();
		apply(session.receive(text));
	}

	/**
	 * Does what came of a message or of something pressed. What is `null` has not changed. Says
	 * whether all there was to send was sent, which it isn't while there is no connection.
	 */
	function apply(update: HostUpdate): boolean {
		// Codes come round again, and this one is someone else's game by now.
		if (update.not_ours) {
			remembered.forget(idKey(code, Role.Host));
			if (openGame.get() === code) openGame.forget();
			showOver(m.game_ended());
		}
		if (update.remember !== null) {
			remembered.set(idKey(code, Role.Host), update.remember);
		}
		if (update.presentation !== null) presentation = update.presentation;
		if (update.locked !== null) bindableGameInfo.locked = update.locked;
		if (update.team_mode !== null) teamMode = update.team_mode;
		if (update.teams_formed) teamsFormed = true;
		if (update.auto_advance !== null) {
			autoAdvance = update.auto_advance;
			autoAdvanceEndsAt = performance.now() + (autoAdvance.next?.remaining ?? 0);
		}
		if (update.rosters !== null) {
			teamRosters = update.rosters;
			leaveWithoutResults();
		}
		if (update.fresh) {
			answersSoFar.forget(code);
			capturedResponses = {};
		}
		if (update.view !== null) {
			closingPodium = update.podium;
			// One more answer to the same slide leaves the list up, for whoever is reading it.
			if (update.moved) playerResponses = undefined;
			shown = screenFrom(update.view);
			if (shown.kind === 'Summary') {
				gameResults.save(code, shown);
				if (openGame.get() === code) openGame.forget();
			}
		}
		if (update.screen !== null) currentScreen = update.screen;
		if (update.has_results !== null) hasResults = update.has_results;
		if (update.can_advance !== null) canAdvance = update.can_advance;
		if (update.timer !== null) {
			startTimer(update.timer.lasts);
			initialTimer = update.timer.lasts;
		}
		if (update.responses !== null) {
			const { index, list } = update.responses;
			playerResponses = responsesFrom(list);
			// Not once the game has moved on from the slide this was asked about.
			if (index !== null) {
				capturedResponses[index] = playerResponses;
				answersSoFar.save(code, index, playerResponses);
			}
		}
		const sent = update.send === null || (connection?.send(update.send) ?? false);
		for (const what of update.tell) connection?.tell(what);
		return sent;
	}

	$effect(() => {
		const gameCode = code;
		return untrack(() => {
			session = undefined;
			showInstead(undefined);
			capturedResponses = answersSoFar.load(gameCode);
			bindableGameInfo = { volumeOn: bindableGameInfo.volumeOn, locked: false };
			connection = connect({
				code: gameCode,
				role: Role.Host,
				past: gameResults.load(gameCode) ? Past.Finished : Past.Returning,
				receive,
				show: showCondition,
				failed: (problem) => showInstead({ kind: 'Error', problem }),
				opening() {
					tabs?.postMessage(gameCode);
					// The last "Next" may never have arrived, so it can be pressed again, and so can "End".
					if (session) apply(session.reconnect());
					leave = undefined;
				},
				checkIn: onrequestteamrosters
			});
			return connection.stop;
		});
	});

	let screensShown = 0;
	$effect.pre(() => {
		if (currentScreen !== undefined) screensShown++;
	});
	provideCameBack(() => screensShown <= 1);

	carryOver(
		() => currentScreen,
		() => (shown?.kind === 'Slide' || shown?.kind === 'Leaderboard' ? shown.index : undefined)
	);

	/** Nobody can have read a screen this new, so pressing "Next" was meant for the one before:
	 *  a double click, or a press just as the time ran out. */
	const TOO_SOON_MS = 400;
	let shownAt = -Infinity;
	$effect(() => {
		void currentScreen;
		void closingPodium;
		shownAt = performance.now();
	});

	// Every screen has its own "Next", so pressing one from the keyboard loses the button that
	// was pressed. The next screen's takes over, to press again without finding it first.
	let byKeyboard = false;

	$effect(() => {
		void shown;
		void closingPodium;
		// The lobby stays up to show the teams, but its button was off for a moment.
		void teamsFormed;
		if (!byKeyboard) return;
		// The last screen's button lets go of the focus only once the screen is drawn.
		const timer = setTimeout(() => {
			if (document.activeElement !== document.body) return;
			const buttons = document.querySelectorAll<HTMLElement>('[data-next] button:enabled');
			Array.from(buttons)
				.filter((button) => !button.closest('[inert]'))
				.at(-1)
				?.focus();
		}, 60);
		return () => clearTimeout(timer);
	});

	function onnext() {
		if (performance.now() - shownAt < TOO_SOON_MS) return;
		// Nor would there be time to read the teams.
		if (currentScreen === 'Lobby' && performance.now() - formedAt < 1000) return;
		byKeyboard = document.activeElement?.matches('button:focus-visible') ?? false;
		if (closingPodium) {
			closingPodium = null;
			return;
		}
		if (session) apply(session.next());
	}

	function onrequestresponses() {
		if (session) apply(session.request_responses());
	}

	// Pull each slide's answers as its results screen comes up, whether or not
	// the host opens the list. Waiting for a click would lose the answers of
	// every slide they clicked past, and this is the last chance to ask.
	$effect(() => {
		const index = resultsIndex;
		if (index === undefined || capturedResponses[index] !== undefined) return;
		untrack(() => onrequestresponses());
	});

	// The server has "ben" after "Zoe", where nobody looking for one name would.
	const { compare: byName } = new Intl.Collator(getLocale(), { numeric: true });

	setHostResponses({
		request: () => onrequestresponses(),
		get list() {
			const answers =
				playerResponses ??
				(resultsIndex === undefined ? undefined : capturedResponses[resultsIndex]);
			return answers && toSorted(answers, (a, b) => byName(a.name, b.name));
		}
	});

	function onrequestteamrosters() {
		if (session) apply(session.request_team_rosters());
	}

	/** How much longer than its other answers the results of a quiz ended early may take. */
	const END_PATIENCE_MS = 2500;

	/** Leaves the game, set while the results of a quiz ended early are awaited. */
	let leave: (() => void) | undefined;
	let leaving: ReturnType<typeof setTimeout> | undefined;
	onMount(() => () => clearTimeout(leaving));

	// An older server never sends the results. It is told from a slow connection by the answer
	// to a question asked right after.
	function leaveWithoutResults() {
		if (!leave) return;
		const go = leave;
		leave = undefined;
		leaving = setTimeout(() => {
			if (currentScreen !== 'Summary') go();
		}, END_PATIENCE_MS);
	}

	setHostEnd((exit) => {
		// The quiz is over already, and its results are behind the podium.
		if (closingPodium) {
			closingPodium = null;
			return;
		}
		const sent = session !== undefined && apply(session.end());
		if (!sent || !hasResults) {
			// Nothing is left to come back to.
			if (sent && openGame.get() === code) openGame.forget();
			exit();
			return;
		}
		clearTimeout(leaving);
		leave = exit;
		onrequestteamrosters();
	});

	setHostTeamRosters({
		request: () => onrequestteamrosters(),
		remove(name) {
			onkick(name);
			onrequestteamrosters();
		},
		get list() {
			return teamRosters;
		},
		get enabled() {
			return teamMode;
		},
		get formed() {
			return teamsFormed;
		}
	});

	setHostAutoAdvance({
		get running() {
			return autoAdvance.running;
		},
		set running(running: boolean) {
			// The countdown stops at once; switching back on waits for the
			// server to say when the next advance is.
			autoAdvance = { running, next: null };
			if (session) apply(session.auto_advance(running));
		},
		get countdown() {
			const next = autoAdvance.next;
			if (!autoAdvance.running || !next) return undefined;
			if (next.screen !== currentScreen) return undefined;
			return { delay: next.delay, endsAt: autoAdvanceEndsAt };
		}
	});

	function onlock(e: boolean) {
		if (session) apply(session.lock(e));
	}

	function onkick(name: string) {
		if (session) apply(session.kick(name));
	}

	function onkeydown(e: KeyboardEvent) {
		// Held down, a key repeats, and would run through the quiz.
		if (e.repeat) {
			if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) e.preventDefault();
			return;
		}
		// With a modifier, it is a shortcut of the browser's, like switching tabs.
		if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
		// Presenter remotes send one or the other, depending on the make.
		// The space bar is easily hit, so it only moves on what waits for the host anyway.
		const isSpace =
			e.key === ' ' &&
			document.activeElement === document.body &&
			document.querySelector('.layout [data-next]') !== null;
		if (e.key !== 'PageDown' && e.key !== 'ArrowRight' && !isSpace) return;
		// In an open dialog, the key scrolls its list.
		if (document.querySelector('dialog[open], :popover-open')) return;
		// The space bar reads on before it moves on, as there is no way back to a list.
		const column = document.querySelector('.column.scrolls');
		if (isSpace && column && column.scrollHeight - column.clientHeight - column.scrollTop > 2) {
			e.preventDefault();
			column.scrollBy({ top: column.clientHeight * 0.85 });
			return;
		}
		// Once the game is over, it scrolls the page.
		if (currentScreen === undefined || (currentScreen === 'Summary' && !closingPodium)) return;
		// Or the next screen would come up scrolled down.
		e.preventDefault();
		onnext();
	}
</script>

<svelte:window {onkeydown} />
<!--
	A game shows the quiz exactly as written: browsers that translate pages on their own (Edge,
	Chrome) would otherwise translate questions and answers, which ruins a language quiz. The
	game's own interface is already in the player's language.
-->
{#if reconnecting}
	<Reconnecting />
{/if}
<!-- Nothing pressed while the connection is down would arrive, so nothing can be. -->
<div class="notranslate" translate="no" inert={reconnecting}>
<Announcer>
{#if shown === undefined}
	<Loading />
{:else if shown.kind === 'Error'}
	<ErrorPage title={shown.problem} {retry} />
{:else if shown.kind === 'Lobby'}
	<Waiting
		{onnext}
		{onlock}
		{onkick}
		{code}
		nextDisabled={!canAdvance}
		players={shown.names}
		bind:bindableGameInfo
	/>
{:else if closingPodium}
	<Podium
		{onnext}
		{onlock}
		bind:bindableGameInfo
		gameInfo={{
			gameCode: code,
			questionIndex: closingPodium.index,
			questionTotalCount: closingPodium.count,
			nextDisabled: false
		}}
		standings={standingsFrom(closingPodium.standings)}
	/>
{:else if shown.kind === 'Summary'}
	{const { stats, player_count, config, options, results, team_mapping } = $derived(shown)}
	<Summary
		{stats}
		{player_count}
		config={addIds(config)}
		{options}
		results={Object.fromEntries(results)}
		team_mapping={Object.fromEntries(team_mapping)}
		{code}
		{capturedResponses}
		origin={getFuizOrigin(code)}
	/>
{:else}
	{const { index, count } = $derived(shown)}
	{const gameInfo = $derived({
		gameCode: code,
		questionIndex: index,
		questionTotalCount: count,
		nextDisabled: !canAdvance,
		explanation: shown.kind === 'Slide' && shown.slide.phase === 'Results' ? shown.slide.explanation : null
	})}
	{#if shown.kind === 'Leaderboard'}
		{const current = $derived(standingsFrom(shown.current))}
		{const prior = $derived(standingsFrom(shown.prior))}
		{#if index + 1 === count && hasWinner(current)}
			<Podium
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				standings={current}
			/>
		{:else}
			<Leaderboard
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				{current}
				{prior}
				leaves={closingPodium === null}
			/>
		{/if}
	{:else}
		{const slide = $derived(shown.slide)}
		{#if slide.phase === 'Announced'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				coming={slide.coming}
				pointsAwarded={slide.points_awarded}
			/>
		{:else if slide.phase === 'Asked'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				media={slide.media}
				timeStarted={initialTimer}
				questionText={slide.question}
			/>
		{:else if slide.phase === 'Open'}
			{const Answers = $derived(answersScreen(slide.task))}
			<Answers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={slide.asked.question}
				media={slide.asked.media}
				task={slide.task}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count}
			/>
		{:else if slide.phase === 'Results'}
			{const Statistics = $derived(statisticsScreen(slide.outcome))}
			<Statistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={slide.asked.question}
				media={slide.asked.media}
				outcome={slide.outcome}
			/>
		{:else}
			<InfoSlideContent
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				title={slide.title}
				body={slide.body}
				media={slide.media}
				timeLeft={timer}
				timeStarted={initialTimer}
			/>
		{/if}
	{/if}
{/if}
</Announcer>
</div>

<style>
	/* only marks the game as not to be translated; adds no box of its own */
	.notranslate {
		display: contents;
	}
</style>
