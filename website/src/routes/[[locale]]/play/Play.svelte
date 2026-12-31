<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { on } from 'svelte/events';
	import { browser } from '$app/environment';
	import { env } from '$env/dynamic/public';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import {
		type Answer,
		deselectTeammate,
		loadClient,
		PlayerSession,
		type PlayerUpdate,
		type Presentation,
		searchTeammate
	} from '$lib/client';
	import Loading from '$lib/feedback/Loading.svelte';
	import Reconnecting from '$lib/feedback/Reconnecting.svelte';
	import { type RecapEntry, setRecap } from '$lib/feedback/recap/context';
	import Announcer from '$lib/game/Announcer.svelte';
	import {
		CONNECT_ATTEMPTS,
		checkGame,
		gameStatus,
		onReturn,
		PATIENCE_MS,
		RECONNECT_ATTEMPTS,
		SILENCE_MS
	} from '$lib/game/connection';
	import { keepAwake } from '$lib/game/keepAwake';
	import { addIds } from '$lib/ids';
	import * as m from '$lib/paraglide/messages.js';
	import { setPresentation } from '$lib/presentation.svelte';
	import { setPlayerGame } from '$lib/question-types/player/game';
	import { remembered } from '$lib/remembered';
	import Formatted from '$lib/text/Formatted.svelte';
	import ChooseName from './ChooseName.svelte';
	import { recapFrom, type Screen, screenFrom } from './fromClient';
	import Join from './Join.svelte';
	import { forgetSummary, readSummary, writeSummary } from './keptSummary';
	import { readOwnAnswer, writeOwnAnswer } from './ownAnswer';
	import { hasPodium, podiumWaits } from './podiumWait';
	import SlideScreens from './SlideScreens.svelte';
	import { loadScreens, type Screens } from './screens';

	/** How long coming back to the game may take before the screen mentions it. */
	const SLOW_MS = 1_500;

	/** How long out of sight is enough for a phone to have cut the connection. */
	const AWAY_MS = 5_000;

	let {
		code,
		typed = false
	}: {
		code: string;
		/** Whether the player comes from the form for the code, rather than by a link. */
		typed?: boolean;
	} = $props();

	let shown = $state.raw<Screen>();

	/** Follows the game: what each message means for the screen, and what to send back. */
	let session: PlayerSession | undefined;

	/** Names the screen the game is on, so a new one can be told from an update to this one. */
	let screen = $state('');

	/** Whether the screen is waiting on this player's answer. */
	let owesAnswer = $state(false);

	/** Whether this question has the player's answer, which brings another screen as well. */
	let hasAnswered = $state(false);

	/** Puts something on screen, which is what the game is at unless `other` says otherwise. */
	function show(next: Screen | undefined, other?: string) {
		shown = next;
		screen = other ?? session?.screen ?? '';
		owesAnswer = other === undefined && (session?.owes_answer ?? false);
		hasAnswered = other === undefined && (session?.has_answered ?? false);
	}

	/** For when there is no game to show. */
	function showProblem(problem: string) {
		session?.give_up();
		show({ kind: 'Error', problem }, 'Error');
	}

	/** The game's own screens, which come after the way in. */
	let screens = $state.raw<Screens>();
	// They would hold up the word from the server that asks for a name, so they come after it.
	// A phone that has been in the game before needs them at once.
	let screensWanted = $derived(
		shown !== undefined || (browser && remembered.get(code + '_play') !== undefined)
	);
	/** Whether the player is at a code or a name, which need none of them. */
	let typing = $derived(shown?.kind === 'Error' || shown?.kind === 'NameChoose');
	$effect(() => {
		if (!screensWanted) return;
		return loadScreens(
			(loaded) => {
				screens = loaded;
			},
			() => !typing
		);
	});

	let setName = $state<string>();

	let recapEntries = $state<RecapEntry[]>([]);

	setPlayerGame({
		get code() {
			return code;
		},
		get slideIndex() {
			return shown?.kind === 'Slide' || shown?.kind === 'Score' ? shown.index : undefined;
		},
		// Known from the first question that was marked: a game that keeps its scores to
		// itself leaves the points out of the recap. Until then there is nothing to show
		// but a zero.
		get hasPoints() {
			return recapEntries.some((entry) => entry.graded && typeof entry.points === 'number');
		}
	});

	let recapViewing = $state<number>();

	setRecap({
		get entries() {
			return recapEntries;
		},
		get viewing() {
			return recapViewing;
		},
		get locked() {
			return owesAnswer;
		},
		get inTeam() {
			return teammates.length > 0;
		},
		view(index) {
			recapViewing = owesAnswer ? undefined : index;
		}
	});

	carryOver(
		() => `${screen}:${hasAnswered}`,
		() => sceneOf(shown)
	);

	/** A question, the way into the game, or the last scores and the results after them. */
	function sceneOf(screen: Screen | undefined): number | string | undefined {
		switch (screen?.kind) {
			case undefined:
			case 'Error':
				return undefined;
			case 'Slide':
			case 'Score':
				return screen.index;
			case 'Summary':
				return screen.config.slides.length - 1;
			default:
				return 'lobby';
		}
	}

	// The form for the code stays while a code typed into it is being tried.
	// svelte-ignore state_referenced_locally
	let fromForm = $state(typed);
	$effect(() => {
		if (shown?.kind === 'Error') fromForm = true;
	});

	// A slide open from the recap gives way to the game's next screen, and to
	// any screen still waiting on an answer, so nobody looking back misses a
	// question.
	$effect(() => {
		void screen;
		untrack(() => {
			recapViewing = undefined;
		});
	});
	$effect(() => {
		if (owesAnswer) {
			untrack(() => {
				recapViewing = undefined;
			});
		}
	});

	let leaderboardName = $state('');

	let teammates = $state<string[]>([]);

	let presentation = $state.raw<Presentation<string>>();
	setPresentation(() => presentation);

	let showAnswers = $state(false);

	let name = $derived((leaderboardName ? leaderboardName + ' - ' : '') + (setName ?? m.you()));

	let sendEvent = $state<(data: string) => void>(() => {});

	/** Whether the summary has to wait for the podium on the host's screen. */
	let podiumFirst = $state(false);

	let reconnecting = $state(false);
	let disconnect = () => {};

	// The screen can't be used while reconnecting, which drops the focus. It goes back to
	// where it was, for whoever plays with a keyboard or was in the middle of typing.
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

	/** Whether the game was given up on for want of a connection, which may yet come back. */
	let unreachable = $state(false);

	$effect(() => {
		if (shown?.kind === 'Summary') {
			writeSummary({
				code,
				summary: shown,
				recap: recapEntries,
				name: setName,
				team: leaderboardName
			});
		}
	});

	/** Shows what is left of a game that is over: its results if this tab has them. */
	function showOver(problem: string) {
		reconnecting = false;
		const kept = readSummary(code);
		if (kept) {
			podiumFirst = false;
			recapEntries = kept.recap;
			setName = kept.name;
			leaderboardName = kept.team ?? '';
			session?.give_up();
			show(kept.summary, 'Summary');
		} else {
			showProblem(problem);
		}
	}

	/** Gives up on the connection now open for a new one. */
	let startOver = () => {};

	/** Whether the server has said anything about this game yet. */
	let everHeard = false;

	/** Forgets the last game, for a player going from one straight to another. */
	function startAfresh() {
		session = undefined;
		setName = undefined;
		show(undefined);
		leaderboardName = '';
		teammates = [];
		recapEntries = [];
		presentation = undefined;
		showAnswers = false;
		podiumFirst = false;
		everHeard = false;
	}

	/**
	 * `attempt` is above zero when coming back to a game whose connection dropped, and `last`
	 * set when that game is over and only its summary may still be had.
	 */
	function connectServer(code: string, attempt = 0, last = false) {
		let watcherId = browser ? remembered.get(code + '_play') : undefined;
		const socket = new WebSocket(
			env.PUBLIC_WS_URL + '/watch/' + code + '/' + (watcherId ?? 'none')
		);
		/** Whether this phone has been in the game before, so the code was once right. */
		const returning = watcherId !== undefined;
		let finished = false;
		let opened = false;
		if (attempt === 0) startAfresh();
		else session?.reconnect();
		unreachable = false;

		// A weak signal can leave a connection hanging, or open with nothing coming through.
		let heard = false;
		/** Whether the end of this connection has been dealt with. */
		let handled = false;
		const patience = setTimeout(() => {
			if (heard) return;
			socket.close();
			dropped();
		}, PATIENCE_MS);

		/** Whether the server has said what to show. */
		const settled = () => session?.settled ?? false;
		let silence: ReturnType<typeof setTimeout> | undefined;

		// The server says nothing to someone without a name once the game is locked, and
		// nothing to anyone about a game it has forgotten.
		async function explainSilence() {
			const status = await checkGame(code);
			if (intentionallyClosed || handled || finished || settled()) return;
			if (status === 'unreachable') {
				socket.close();
				dropped();
				return;
			}
			finished = true;
			clearTimeout(slow);
			socket.close();
			if (status === 'over') {
				showOver(returning ? m.game_ended() : m.code_not_exist());
			} else {
				reconnecting = false;
				showProblem(m.game_locked());
			}
		}

		function startAgain() {
			if (intentionallyClosed || handled || finished) return;
			socket.close();
			dropped();
		}
		startOver = startAgain;

		// A line can die without a word, and an answer gets no reply to miss: this phone would
		// wait on the same question for the rest of the game.
		let overdue: ReturnType<typeof setTimeout> | undefined;
		function expectWord(due: number | null) {
			clearTimeout(overdue);
			if (due === null) return;
			const waiting = screen;
			overdue = setTimeout(() => {
				if (screen === waiting) startAgain();
			}, due + SILENCE_MS);
		}

		// Coming back is mostly too quick to mention.
		const slow = setTimeout(() => {
			if (attempt > 0 && !settled() && !handled && shown?.kind !== 'Error') reconnecting = true;
		}, SLOW_MS);

		/** What the server said before there was anything here to understand it. */
		let early: string[] | undefined = [];

		loadClient().then((loaded) => {
			if (intentionallyClosed || handled || finished) return;
			if (loaded !== 'ready') {
				finished = true;
				clearTimeout(slow);
				reconnecting = false;
				showProblem(loaded === 'unsupported' ? m.cannot_run_game() : m.cannot_connect());
				socket.close();
				return;
			}
			const missed = early ?? [];
			early = undefined;
			for (const text of missed) receive(text);
		});

		socket.addEventListener('message', ({ data }) => {
			heard = true;
			everHeard = true;
			if (early) early.push(data);
			else receive(data);
		});

		function receive(text: string) {
			if (intentionallyClosed) return;
			session ??= new PlayerSession(code, readOwnAnswer());
			const update = session.receive(text, Date.now());

			// Counted from the last word, as a long game's recap may take a slow phone a while.
			clearTimeout(silence);
			if (!settled()) silence = setTimeout(explainSilence, SILENCE_MS);

			if (update.remember !== null) {
				watcherId = update.remember;
				remembered.set(code + '_play', watcherId);
			}
			if (update.presentation !== null) presentation = update.presentation;
			if (update.name !== null) setName = update.name;
			if (update.team !== null) leaderboardName = update.team;
			if (update.teammates !== null) teammates = update.teammates;
			if (update.show_answers !== null) showAnswers = update.show_answers;
			if (update.recap !== null) recapEntries = recapFrom(update.recap);
			if (update.podium !== null) {
				podiumFirst =
					update.podium === 'Starts' || (update.podium === 'MayBeOn' && podiumWaits(code));
			}
			// Codes are handed out again: this is a new game, and the last one's results are no
			// longer what its code stands for. A game that is over sends them anew.
			if (update.joined) forgetSummary(code);
			// Nothing can be answered before the screen is the game's own again.
			if (update.view !== null) reconnecting = false;
			apply(update);
			if (update.over) {
				finished = true;
				socket.close();
			}
			expectWord(update.due);
		}

		let intentionallyClosed = false;

		socket.addEventListener('close', (closeEvent) => {
			if (!intentionallyClosed && !handled && closeEvent.code === 4141) {
				// Joining again takes the game back from the other tab.
				finished = true;
				reconnecting = false;
				showProblem(m.open_elsewhere());
			}
			dropped();
		});

		async function dropped() {
			clearTimeout(patience);
			clearTimeout(slow);
			clearTimeout(overdue);
			if (intentionallyClosed || handled || finished) return;
			handled = true;

			if (last) {
				showOver(m.game_ended());
				return;
			}
			session?.doubt_answer(Date.now());

			const joined = opened || everHeard;
			// Behind a notice that the connection is lost, trying again is quiet.
			const quiet = shown?.kind === 'Error';
			const attempts = joined && !quiet ? RECONNECT_ATTEMPTS : CONNECT_ATTEMPTS;
			reconnecting = joined && !quiet;

			let tried = heard ? 0 : attempt;
			let status: Awaited<ReturnType<typeof gameStatus>>;
			do {
				status = await gameStatus(code, tried++);
				if (intentionallyClosed) return;
			} while (status === 'unreachable' && tried < attempts);

			if (status === 'on' && tried < attempts) {
				connectServer(code, tried);
				return;
			}
			if (status === 'over' && joined && watcherId !== undefined) {
				// It ended while this phone was away: its summary may still be there.
				connectServer(code, Math.max(tried, 1), true);
				return;
			}
			if (status === 'over') {
				showOver(joined || returning ? m.game_ended() : m.code_not_exist());
			} else if (readSummary(code)) {
				// The host may have shut the server down along with the game.
				showOver(m.game_ended());
			} else {
				reconnecting = false;
				showProblem(joined ? m.connection_lost_join() : m.cannot_connect());
				unreachable = true;
			}
		}

		socket.addEventListener('open', () => {
			opened = true;
			if (watcherId === undefined) {
				socket.send(JSON.stringify({ Ghost: 'DemandId' }));
			} else {
				socket.send(JSON.stringify({ Ghost: { ClaimId: watcherId } }));
			}
		});

		sendEvent = (data: string) => {
			if (socket.readyState === WebSocket.OPEN) {
				socket.send(data);
			} else if (socket.readyState === WebSocket.CONNECTING) {
				socket.addEventListener('open', () => socket.send(data), { once: true });
			}
		};

		disconnect = () => {
			intentionallyClosed = true;
			reconnecting = false;
			clearTimeout(patience);
			clearTimeout(silence);
			clearTimeout(slow);
			clearTimeout(overdue);
			socket.close();
		};
	}

	$effect(() => {
		const gameCode = code;

		untrack(() => connectServer(gameCode));
		return () => disconnect();
	});

	// A phone unlocked, or back in reach of the Wi-Fi, gets into the game again by itself.
	$effect(() => {
		if (!unreachable) return;
		const gameCode = code;
		return onReturn(() => {
			disconnect();
			connectServer(gameCode, 1);
		});
	});

	// A phone that was in another app may hold a connection that was cut without a word: the
	// game would go on without this screen ever moving.
	$effect(() => {
		const gameCode = code;
		let hiddenAt: number | undefined;
		const hide = () => {
			if (document.visibilityState === 'hidden') hiddenAt = Date.now();
		};
		const unlisten = on(document, 'visibilitychange', hide);
		const stop = onReturn(() => {
			const away = hiddenAt !== undefined;
			const glance = hiddenAt !== undefined && Date.now() - hiddenAt < AWAY_MS;
			hiddenAt = undefined;
			if (glance || over || reconnecting || shown === undefined) return;
			// An answer from before the phone was put away went out over a good connection.
			if (!away) session?.doubt_answer(Date.now());
			else session?.trust_answer();
			disconnect();
			connectServer(gameCode, 1);
		});
		return () => {
			unlisten();
			stop();
		};
	});

	// Once the game is over there is nothing to stay awake for.
	let over = $derived(shown?.kind === 'Error' || shown?.kind === 'Summary');
	$effect(() => {
		if (!over) return keepAwake();
	});

	/** Does what came of a message, a name or an answer. */
	function apply({ view, keep_answer, forget_answer, send }: PlayerUpdate) {
		if (view !== null) show(screenFrom(view));
		if (keep_answer !== null) writeOwnAnswer(keep_answer);
		else if (forget_answer) writeOwnAnswer(null);
		if (send !== null) sendEvent(send);
		// Either the name or its reply got lost, or the game was locked meanwhile, which
		// some servers don't say. A new connection tells which.
		if (view?.kind === 'NameChoose' && view.sending) {
			const request = shown;
			const tryAgain = startOver;
			setTimeout(() => {
				if (shown === request) tryAgain();
			}, SILENCE_MS);
		}
	}

	function requestName(name: string) {
		if (session) apply(session.choose_name(name));
	}

	function answer(value: Answer) {
		if (session) apply(session.answer(value, Date.now()));
	}
</script>

<!--
	A game shows the quiz exactly as written: browsers that translate pages on their own (Edge,
	Chrome) would otherwise translate questions and answers, which ruins a language quiz. The
	game's own interface is already in the player's language.
-->
{#if reconnecting}
	<Reconnecting />
{/if}
<!-- Nothing tapped while the connection is down would arrive, so nothing can be. -->
<div class="notranslate" translate="no" inert={reconnecting}>
<Announcer prompt={owesAnswer ? m.time_to_answer() : ''}>
{#if shown === undefined && !fromForm}
	<Loading />
{:else if shown === undefined || shown.kind === 'Error'}
	<!-- Whatever went wrong, the way back is a code: another one, or this one again. -->
	<Join {code} joining={shown === undefined} problem={shown?.problem} />
{:else if shown.kind === 'NameChoose'}
	<ChooseName setName={requestName} sending={shown.sending} problem={shown.error} />
{:else if screens === undefined}
	<Loading />
{:else}
	{const { AwaitPodium, ChooseTeammates, FindTeam, Leaderboard, Summary, WaitingMobile } = $derived(screens)}
	{#if shown.kind === 'Waiting'}
		<WaitingMobile {name} />
	{:else if shown.kind === 'FindTeam'}
		<FindTeam {name} teamName={shown.team} {teammates} />
	{:else if shown.kind === 'TeammatePicker'}
		<ChooseTeammates
			{name}
			selected={shown.selected}
			suggestions={shown.suggestions}
			notFound={shown.not_found}
			ownName={setName}
			max_selection={shown.max_selection}
			onsearch={(query) => sendEvent(searchTeammate(query))}
			ondeselect={(teammate) => sendEvent(deselectTeammate(teammate))}
		/>
	{:else if shown.kind === 'Slide'}
		<SlideScreens slide={shown.slide} score={shown.score} {screens} {name} {showAnswers} onanswer={answer} />
	{:else if shown.kind === 'Score'}
		{const { score, standing, index, count } = $derived(shown)}
		{const final = $derived(index + 1 === count)}
		{#snippet leaderboard()}
			<Leaderboard
				{name}
				{score}
				{standing}
				{final}
				earned={recapEntries.find((entry) => entry.index === index)?.points}
			/>
		{/snippet}
		{#if final && standing && hasPodium(standing)}
			<AwaitPodium place={standing.position} {name} {score}>
				{@render leaderboard()}
			</AwaitPodium>
		{:else}
			{@render leaderboard()}
		{/if}
	{:else}
		{const { score, points, config } = $derived(shown)}
		{#snippet summary()}
			<Summary name={setName && name} {score} recap={recapEntries} {points} config={addIds(config)} />
		{/snippet}
		{#if podiumFirst && score}
			<AwaitPodium place={score.position} {name} score={score.points}>
				{@render summary()}
			</AwaitPodium>
		{:else}
			{@render summary()}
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
