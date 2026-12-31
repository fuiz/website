<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { on } from 'svelte/events';
	import { env } from '$env/dynamic/public';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import { shownAnswer } from '$lib/answers';
	import {
		type AutoAdvanceStatus,
		type ClosingPodium,
		type HostScreen,
		HostSession,
		loadClient,
		type Presentation
	} from '$lib/client';
	import { getFuizOrigin } from '$lib/clientOnly';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import Reconnecting from '$lib/feedback/Reconnecting.svelte';
	import Announcer from '$lib/game/Announcer.svelte';
	import { provideCameBack } from '$lib/game/cameBack';
	import {
		CONNECT_ATTEMPTS,
		gameStatus,
		onReturn,
		PATIENCE_MS,
		RECONNECT_ATTEMPTS,
		SILENCE_MS
	} from '$lib/game/connection';
	import { keepAwake } from '$lib/game/keepAwake';
	import { hasWinner } from '$lib/game/podium';
	import { musicWasOn, openGame } from '$lib/gameOptions';
	import { addIds } from '$lib/ids';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import { setPresentation } from '$lib/presentation.svelte';
	import BrainstormIdeas from '$lib/question-types/brainstorm/host/Ideas.svelte';
	import BrainstormStatistics from '$lib/question-types/brainstorm/host/Statistics.svelte';
	import BrainstormVoting from '$lib/question-types/brainstorm/host/Voting.svelte';
	import FreeTextAnswers from '$lib/question-types/free-text/host/Answers.svelte';
	import FreeTextStatistics from '$lib/question-types/free-text/host/Statistics.svelte';
	import {
		type BindableGameInfo,
		setHostAutoAdvance,
		setHostEnd,
		setHostResponses,
		setHostTeamRosters,
		type TeamRoster
	} from '$lib/question-types/host/types';
	import InfoSlideContent from '$lib/question-types/info-slide/host/Content.svelte';
	import QuestionAnswers from '$lib/question-types/mcq/host/Answers.svelte';
	import QuestionStatistics from '$lib/question-types/mcq/host/Statistics.svelte';
	import OrderAnswers from '$lib/question-types/order/host/Answers.svelte';
	import OrderStatistics from '$lib/question-types/order/host/Statistics.svelte';
	import PinAnswers from '$lib/question-types/pin/host/Answers.svelte';
	import PinStatistics from '$lib/question-types/pin/host/Statistics.svelte';
	import PollAnswers from '$lib/question-types/poll/host/Answers.svelte';
	import PollStatistics from '$lib/question-types/poll/host/Statistics.svelte';
	import ScaleAnswers from '$lib/question-types/scale/host/Answers.svelte';
	import ScaleStatistics from '$lib/question-types/scale/host/Statistics.svelte';
	import SliderAnswers from '$lib/question-types/slider/host/Answers.svelte';
	import SliderStatistics from '$lib/question-types/slider/host/Statistics.svelte';
	import TypeAnswerStatistics from '$lib/question-types/type-answer/host/Statistics.svelte';
	import { remembered } from '$lib/remembered';
	import { toSorted } from '$lib/util';
	import { type AnswersSoFar, answersSoFar, gameResults } from './answersSoFar';
	import { responsesFrom, type Screen } from './fromClient';
	import Leaderboard from './Leaderboard.svelte';
	import Podium from './Podium.svelte';
	import Question from './Question.svelte';
	import SlideAnnouncement from './SlideAnnouncement.svelte';
	import Summary from './Summary.svelte';
	import Waiting from './Waiting.svelte';

	let shown = $state.raw<Screen>();

	/** Follows the game: what each message means for the screen, and what to send back. */
	let session: HostSession | undefined;

	/** The screen the host is on, which goes along with each "Next". */
	let currentScreen = $state.raw<HostScreen>();

	/** The slide whose results are up. */
	let resultsIndex = $state<number>();

	/** Whether "Next" does anything: not in an empty lobby, nor a second time on one screen. */
	let canAdvance = $state(false);

	/** Puts what the game is at on screen. */
	function show(next: Screen, screen: HostScreen | null) {
		shown = next;
		currentScreen = screen ?? undefined;
		resultsIndex = session?.results_index;
		canAdvance = session?.can_advance ?? false;
	}

	/** Puts something else there, for when that can't be known any more. */
	function showInstead(next: Screen | undefined) {
		shown = next;
		currentScreen = next?.kind === 'Summary' ? 'Summary' : undefined;
		resultsIndex = undefined;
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
	let presentation = $state.raw<Presentation<string>>();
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

	/** Says whether it was sent, which it isn't while there is no connection. */
	let sendEvent = $state<(data: string) => boolean>(() => false);
	let closeEvent = $state<() => void>(() => {});

	let reconnecting = $state(false);
	let disconnect = () => {};

	/** Whether the game was given up on for want of a connection, which may yet come back. */
	let unreachable = $state(false);

	/** Whether another tab has taken the game over. Loading this one again takes it back. */
	let elsewhere = $state(false);

	// Tabs with the same game tell each other when they connect. Not every server hangs up on
	// the one left behind, which would then keep taking the game back.
	let tabs: BroadcastChannel | undefined;

	onMount(() => {
		tabs = new BroadcastChannel('host');
		tabs.onmessage = ({ data }) => {
			const over = (shown?.kind === 'Error' || currentScreen === 'Summary') && !unreachable;
			if (data === code && !over) handOver();
		};
		return () => tabs?.close();
	});

	function handOver() {
		disconnect();
		unreachable = false;
		elsewhere = true;
		showInstead({ kind: 'Error', problem: m.hosting_in_other_tab() });
	}

	/** Whether the server has ever said anything: until then, there is no game to come back to. */
	let joined = false;
	let heardAt = 0;

	/** Whether a game said to be over was already asked for its results. */
	let askedResults = false;

	/** A connection that worked for less than this doesn't count, or a server that
	 *  hangs up on everyone would be called again and again without end. */
	const LASTED_MS = 5000;

	/** Takes the connection for lost unless the server says something soon. */
	let expectReply = () => {};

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

	/** Gives the connection up at once, without waiting for an answer that can't come. */
	let cutOff = () => {};

	/** How soon a server that is there says something, once the browser says it's offline. */
	const OFFLINE_MS = 1_000;

	// Browsers are mistaken about it at times, as when a VPN comes and goes or the server is on
	// this very network, and a game that goes on fine must not stop for it.
	onMount(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const offline = () => {
			const asked = performance.now();
			const cut = cutOff;
			checkConnection();
			clearTimeout(timer);
			timer = setTimeout(() => {
				if (heardAt < asked) cut();
			}, OFFLINE_MS);
		};
		const unlisten = on(window, 'offline', offline);
		return () => {
			clearTimeout(timer);
			unlisten();
		};
	});

	/** `attempt` is above zero when coming back to a game whose connection dropped. */
	function connectServer(code: string, attempt = 0) {
		tabs?.postMessage(code);
		let watcherId = remembered.get(code + '_host');
		const socket = new WebSocket(env.PUBLIC_WS_URL + '/watch/' + code + '/' + (watcherId ?? ''));

		let finished = false;
		let spokeAt = Infinity;
		/** Whether the end of this connection has been dealt with. */
		let handled = false;

		// A weak signal can leave a connection hanging, or cut it without the browser noticing.
		let patience: ReturnType<typeof setTimeout> | undefined;
		let silence: ReturnType<typeof setTimeout> | undefined;
		const stopWaiting = () => {
			clearTimeout(patience);
			clearTimeout(silence);
			patience = undefined;
			silence = undefined;
		};
		expectReply = () => {
			// Said well before giving up, or "Next" would seem to do nothing.
			silence ??= setTimeout(() => {
				if (joined && !unreachable) reconnecting = true;
			}, SILENCE_MS);
			// From the first question left unanswered, however many are asked after it.
			patience ??= setTimeout(() => {
				socket.close();
				dropped();
			}, PATIENCE_MS);
		};
		expectReply();
		if (attempt === 0) {
			session = undefined;
			showInstead(undefined);
			joined = false;
			capturedResponses = answersSoFar.load(code);
			bindableGameInfo = {
				volumeOn: bindableGameInfo.volumeOn,
				locked: false
			};
		} else {
			// The last "Next" may never have arrived, so it can be pressed again, and so can "End".
			session?.reconnect();
			canAdvance = session?.can_advance ?? false;
			leave = undefined;
		}

		/** What the server said before there was anything here to understand it. */
		let early: string[] | undefined = [];

		loadClient().then((loaded) => {
			if (handled || intentionallyClosed || finished) return;
			if (loaded !== 'ready') {
				finished = true;
				stopWaiting();
				showInstead({
					kind: 'Error',
					problem: loaded === 'unsupported' ? m.cannot_run_game() : m.cannot_connect()
				});
				socket.close();
				return;
			}
			const missed = early ?? [];
			early = undefined;
			for (const text of missed) receive(text);
		});

		socket.addEventListener('message', ({ data }) => {
			if (handled || intentionallyClosed) return;
			stopWaiting();
			joined = true;
			askedResults = false;
			heardAt = performance.now();
			spokeAt = Math.min(spokeAt, heardAt);
			reconnecting = false;
			unreachable = false;
			if (early) early.push(data);
			else receive(data);
		});

		function receive(text: string) {
			if (handled || intentionallyClosed) return;
			session ??= new HostSession();
			const update = session.receive(text);

			// Codes come round again, and this one is someone else's game by now.
			if (update.not_ours) {
				handled = true;
				remembered.forget(code + '_host');
				if (openGame.get() === code) openGame.forget();
				showInstead(gameResults.load(code) ?? { kind: 'Error', problem: m.game_ended() });
				socket.close();
				return;
			}

			if (update.remember !== null) {
				watcherId = update.remember;
				remembered.set(code + '_host', watcherId);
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
				show(update.view, update.screen);
				if (update.over && update.view.kind === 'Summary') gameResults.save(code, update.view);
			}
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
			if (update.over) {
				finished = true;
				if (openGame.get() === code) openGame.forget();
				socket.close();
			}
		}

		let intentionallyClosed = false;

		socket.addEventListener('close', (closeEvent) => {
			if (!intentionallyClosed && !handled && closeEvent.code === 4141) {
				handOver();
				return;
			}
			dropped();
		});

		async function dropped() {
			stopWaiting();
			if (intentionallyClosed || handled || finished) return;
			// Behind a notice that the connection is lost, trying again is quiet.
			const quiet = unreachable;
			if (!quiet && shown?.kind === 'Error') return;
			handled = true;

			const attempts = joined && !quiet ? RECONNECT_ATTEMPTS : CONNECT_ATTEMPTS;
			reconnecting = joined && !quiet;

			let tried = performance.now() - spokeAt > LASTED_MS ? 0 : attempt;
			let status: Awaited<ReturnType<typeof gameStatus>>;
			do {
				status = await gameStatus(code, tried++);
				if (intentionallyClosed) return;
			} while (status === 'unreachable' && tried < attempts);

			// The connection may have gone just as the quiz ended, and the server keeps the results.
			const resultsWaiting = status === 'over' && joined && !askedResults;
			if (resultsWaiting || (status === 'on' && tried < attempts)) {
				askedResults = resultsWaiting;
				connectServer(code, tried);
				return;
			}
			reconnecting = false;
			if (status === 'over') {
				unreachable = false;
				showInstead(
					gameResults.load(code) ?? {
						kind: 'Error',
						problem: joined ? m.game_ended() : m.code_not_exist()
					}
				);
			} else if (!quiet) {
				showInstead({
					kind: 'Error',
					problem: joined ? m.connection_closed() : m.cannot_connect()
				});
				unreachable = true;
			}
		}

		socket.addEventListener('open', () => {
			if (watcherId === undefined) {
				socket.send(JSON.stringify({ Ghost: 'DemandId' }));
			} else {
				socket.send(JSON.stringify({ Ghost: { ClaimId: watcherId } }));
			}
		});

		sendEvent = (data: string) => {
			if (socket.readyState !== WebSocket.OPEN) return false;
			socket.send(data);
			return true;
		};

		closeEvent = () => {
			intentionallyClosed = true;
			reconnecting = false;
			stopWaiting();
			socket.close();
		};

		cutOff = () => {
			socket.close();
			dropped();
		};

		disconnect = closeEvent;
	}

	$effect(() => {
		const gameCode = code;
		untrack(() => connectServer(gameCode));
		return () => disconnect();
	});

	// A connection can die without the browser noticing, on a laptop that slept or a Wi-Fi that
	// comes and goes, and who joins from then on would never show. The server always answers
	// this question.
	function checkConnection() {
		if (currentScreen === undefined || currentScreen === 'Summary' || reconnecting) return;
		onrequestteamrosters();
		expectReply();
	}

	$effect(() => {
		const gameCode = code;
		return onReturn(() => {
			if (!unreachable) {
				checkConnection();
			} else if (document.visibilityState === 'visible') {
				// Not from the background, where it could take the game from the tab in front.
				disconnect();
				connectServer(gameCode, 1);
			}
		});
	});

	/** How long the server may say nothing before it is asked whether it is still there. */
	const QUIET_MS = 20_000;

	onMount(() => {
		const checking = setInterval(() => {
			if (document.visibilityState !== 'visible') return;
			if (performance.now() - heardAt >= QUIET_MS) checkConnection();
		}, QUIET_MS / 4);
		return () => clearInterval(checking);
	});

	let screenKey = $derived(JSON.stringify(currentScreen));

	let screensShown = 0;
	$effect.pre(() => {
		if (screenKey !== undefined) screensShown++;
	});
	provideCameBack(() => screensShown <= 1);

	carryOver(
		() => screenKey,
		() => (shown?.kind === 'Slide' || shown?.kind === 'Leaderboard' ? shown.index : undefined)
	);

	/** Nobody can have read a screen this new, so pressing "Next" was meant for the one before:
	 *  a double click, or a press just as the time ran out. */
	const TOO_SOON_MS = 400;
	let shownAt = -Infinity;
	$effect(() => {
		void screenKey;
		void closingPodium;
		shownAt = performance.now();
	});

	// Every screen has its own "Next", so pressing one from the keyboard loses the button that
	// was pressed. The next screen's takes over, to press again without finding it first.
	let byKeyboard = false;

	$effect(() => {
		void currentScreen;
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
		const next = session?.next();
		if (!next || !sendEvent(next)) return;
		expectReply();
		session?.advanced();
		canAdvance = false;
	}

	function onrequestresponses() {
		if (session) sendEvent(session.request_responses());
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
		if (session) sendEvent(session.request_team_rosters());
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
		const sent = session !== undefined && sendEvent(session.end());
		// With no question finished there are no results either.
		const finished = session?.has_results ?? false;
		if (!sent || !finished) {
			// Nothing is left to come back to.
			if (sent && openGame.get() === code) openGame.forget();
			exit();
			return;
		}
		clearTimeout(leaving);
		leave = exit;
		onrequestteamrosters();
		expectReply();
	});

	setHostTeamRosters({
		request: () => onrequestteamrosters(),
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
			if (session) sendEvent(session.auto_advance(running));
		},
		get countdown() {
			const next = autoAdvance.next;
			if (!autoAdvance.running || !next) return undefined;
			if (JSON.stringify(next.screen) !== JSON.stringify(currentScreen)) return undefined;
			return { delay: next.delay, endsAt: autoAdvanceEndsAt };
		}
	});

	function onlock(e: boolean) {
		if (session) sendEvent(session.lock(e));
	}

	function onkick(name: string) {
		if (session) sendEvent(session.kick(name));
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

	onMount(() => () => closeEvent());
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
	<ErrorPage title={shown.problem} retry={unreachable || elsewhere} />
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
		standings={closingPodium.standings}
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
		{const { current, prior } = $derived(shown.leaderboard)}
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
			{const {
				task,
				answered_count: answeredCount,
				asked: { question: questionText, media }
			} = $derived(slide)}
			{#if task.kind === 'MultipleChoice'}
				<QuestionAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					answers={task.choices.map((choice, i) => (choice ? shownAnswer(choice, i) : undefined))}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'TypeAnswer'}
				<FreeTextAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					mode="OpenEnded"
					maxEntries={1}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'Order'}
				<OrderAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					answers={task.items}
					axis_labels={{ from: task.axis_labels.from ?? '', to: task.axis_labels.to ?? '' }}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'Slider'}
				<SliderAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					range={task.range}
					unit={task.unit}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'Scale'}
				<ScaleAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					points={task.points}
					labels={task.labels}
					style={task.style}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'Poll'}
				<PollAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					answers={task.choices.map(shownAnswer)}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'Pin'}
				<PinAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'FreeText'}
				<FreeTextAnswers
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					mode={task.mode}
					maxEntries={task.max_entries}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else if task.kind === 'Ideas'}
				<BrainstormIdeas
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					ideas={task.ideas}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
					{media}
				/>
			{:else}
				<BrainstormVoting
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					ideas={task.ideas}
					maxVotes={task.max_votes}
					timeLeft={timer}
					timeStarted={initialTimer}
					{answeredCount}
				/>
			{/if}
		{:else if slide.phase === 'Results'}
			{const { outcome, asked: { question: questionText, media } } = $derived(slide)}
			{#if outcome.kind === 'MultipleChoice'}
				<QuestionStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					answers={outcome.choices.map(({ content, correct, count }, i) => ({
						...shownAnswer(content, i),
						correct,
						count
					}))}
					answeredCount={outcome.answer_mode === 'MultipleAnswers' ? outcome.answered_count : null}
					{media}
				/>
			{:else if outcome.kind === 'TypeAnswer'}
				<TypeAnswerStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					caseSensitive={outcome.case_sensitive}
					answers={outcome.answers}
					results={outcome.results}
					{media}
				/>
			{:else if outcome.kind === 'Order'}
				<OrderStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					answers={outcome.items}
					shown={outcome.shown}
					results={outcome.results}
					axis_labels={{ from: outcome.axis_labels.from ?? '', to: outcome.axis_labels.to ?? '' }}
					{media}
				/>
			{:else if outcome.kind === 'Slider'}
				<SliderStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					range={outcome.range}
					unit={outcome.unit}
					correct={outcome.correct}
					tolerance={outcome.tolerance}
					results={outcome.results}
					{media}
				/>
			{:else if outcome.kind === 'Scale'}
				<ScaleStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					points={outcome.points}
					labels={outcome.labels}
					style={outcome.style}
					results={outcome.results}
					{media}
				/>
			{:else if outcome.kind === 'Poll'}
				<PollStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					answers={outcome.choices.map(shownAnswer)}
					results={outcome.results}
					{media}
				/>
			{:else if outcome.kind === 'Pin'}
				<PinStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					correctShape={outcome.correct_area}
					results={outcome.results ?? { pins: [], correct_count: null, total_count: 0 }}
					{media}
				/>
			{:else if outcome.kind === 'FreeText'}
				<FreeTextStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					mode={outcome.mode}
					results={outcome.results ?? { entries: [], total_entries: 0, total_count: 0 }}
					{media}
				/>
			{:else}
				<BrainstormStatistics
					{onnext}
					{onlock}
					bind:bindableGameInfo
					{gameInfo}
					{questionText}
					results={outcome.results}
					{media}
				/>
			{/if}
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
