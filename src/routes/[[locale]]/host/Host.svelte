<script lang="ts">
	import { onMount, setContext, tick, untrack } from 'svelte';
	import { env } from '$env/dynamic/public';
	import { carryOver } from '$lib/animation/carryOver.svelte';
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
	import { finalStandings, hasWinner, type Standings } from '$lib/game/podium';
	import { musicWasOn, openGame } from '$lib/gameOptions';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import { type Presentation, setPresentation } from '$lib/presentation.svelte';
	import BrainstormIdeas from '$lib/question-types/brainstorm/host/Ideas.svelte';
	import BrainstormStatistics from '$lib/question-types/brainstorm/host/Statistics.svelte';
	import BrainstormVoting from '$lib/question-types/brainstorm/host/Voting.svelte';
	import FreeTextAnswers from '$lib/question-types/free-text/host/Answers.svelte';
	import FreeTextStatistics from '$lib/question-types/free-text/host/Statistics.svelte';
	import {
		type BindableGameInfo,
		HOST_AUTO_ADVANCE,
		HOST_END,
		HOST_RESPONSES,
		HOST_TEAM_ROSTERS,
		type HostAutoAdvance,
		type HostEnd,
		type HostResponses,
		type HostTeamRosters,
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
	import { toSorted, zip } from '$lib/util';
	import {
		type AutoAdvanceStatus,
		hostScreenFromState,
		type IncomingMessage,
		resultsSlideIndex,
		type State
	} from '.';
	import { type AnswersSoFar, answersSoFar, gameResults } from './answersSoFar';
	import Leaderboard from './Leaderboard.svelte';
	import {
		handleBrainstormMessage,
		handleFreeTextMessage,
		handleGameMessage,
		handleInfoSlideMessage,
		handleMultipleChoiceMessage,
		handleOrderMessage,
		handlePinMessage,
		handlePollMessage,
		handleScaleMessage,
		handleSliderMessage,
		handleTypeAnswerMessage,
		isForPlayers,
		type QuestionMessageResult
	} from './messageHandler';
	import Podium from './Podium.svelte';
	import Question from './Question.svelte';
	import SlideAnnouncement from './SlideAnnouncement.svelte';
	import Summary from './Summary.svelte';
	import Waiting from './Waiting.svelte';

	let currentState = $state<State>();

	// The scores as last shown, and the podium still to be shown over the summary
	// when the quiz ends on a slide with no scores screen of its own, like a poll.
	let lastStandings: Standings = [];
	let closingPodium = $state<{ standings: Standings; index: number; count: number }>();

	// Who answered the current slide. Dropped whenever the slide changes so it
	// can never show stale names.
	let playerResponses = $state<{ name: string; answer: string }[]>();

	// Who is on each team. Unlike the responses above this is not slide-scoped,
	// so it survives an advance; it is re-fetched rather than patched, because
	// a member dropping raises no event the host could key an update off.
	let teamRosters = $state<TeamRoster[]>();
	let presentation = $state<Presentation>();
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

	// The slide we last asked about, so a reply that lands after the host has
	// advanced is filed against the right question, or dropped.
	let requestedIndex: number | undefined;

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

	function applyQuestionResult(result: QuestionMessageResult) {
		if (result.newState !== undefined) {
			const before = screenKey;
			currentState = result.newState;
			// One more answer to the same slide leaves the list up, for whoever is reading it.
			if (screenKey !== before) playerResponses = undefined;
		}
		if (result.timer !== undefined) {
			startTimer(result.timer);
		}
		if (result.initialTimer !== undefined) {
			initialTimer = result.initialTimer;
		}
	}

	/**
	 * The podium to show ahead of `next`, if the game is ending without the host
	 * having seen the final scores. Coming back to a finished game shows none.
	 */
	function podiumBefore(next: State): typeof closingPodium {
		if ('Slide' in next) {
			if ('Leaderboard' in next.Slide) lastStandings = next.Slide.Leaderboard.current;
			return undefined;
		}
		if (!('Game' in next && 'Summary' in next.Game)) return undefined;
		if (currentState === undefined || !('Slide' in currentState)) return undefined;
		// Scores between two questions are no podium, when the quiz is ended on them.
		const last = currentState.index + 1 === currentState.count;
		if ('Leaderboard' in currentState.Slide && last) return undefined;

		const { options, results } = next.Game.Summary;
		const standings = finalStandings(results, lastStandings);
		if (options.no_leaderboard || !hasWinner(standings)) return undefined;
		return { standings, index: currentState.index, count: currentState.count };
	}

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
			const over =
				currentState !== undefined &&
				('Error' in currentState || currentScreen === 'Summary') &&
				!unreachable;
			if (data === code && !over) handOver();
		};
		return () => tabs?.close();
	});

	function handOver() {
		disconnect();
		unreachable = false;
		elsewhere = true;
		currentState = { Error: m.hosting_in_other_tab() };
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
		window.addEventListener('offline', offline);
		return () => {
			clearTimeout(timer);
			window.removeEventListener('offline', offline);
		};
	});

	/** `attempt` is above zero when coming back to a game whose connection dropped. */
	function connectServer(code: string, attempt = 0) {
		tabs?.postMessage(code);
		let watcherId = remembered.get(code + '_host');
		let socket = new WebSocket(env.PUBLIC_WS_URL + '/watch/' + code + '/' + (watcherId ?? ''));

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
			currentState = undefined;
			joined = false;
			capturedResponses = answersSoFar.load(code);
			bindableGameInfo = {
				volumeOn: bindableGameInfo.volumeOn,
				locked: false
			};
		} else {
			// The last "Next" may never have arrived, so it can be pressed again, and so can "End".
			lastSentScreen = null;
			leave = undefined;
		}

		// Listen for messages
		socket.addEventListener('message', (event) => {
			if (handled || intentionallyClosed) return;
			let newMessage: IncomingMessage = JSON.parse(event.data);
			stopWaiting();
			joined = true;
			askedResults = false;
			heardAt = performance.now();
			spokeAt = Math.min(spokeAt, heardAt);
			reconnecting = false;
			unreachable = false;

			// Codes come round again, and this one is someone else's game by now.
			if (isForPlayers(newMessage)) {
				handled = true;
				remembered.forget(code + '_host');
				if (openGame.get() === code) openGame.forget();
				currentState = gameResults.load(code) ?? { Error: m.game_ended() };
				socket.close();
				return;
			}

			if ('Game' in newMessage) {
				const result = handleGameMessage(newMessage.Game, {
					code,
					currentState,
					watcherId,
					bindableGameInfo
				});
				if (result.newState !== undefined) {
					closingPodium = podiumBefore(result.newState);
					if ('WaitingScreen' in newMessage.Game) {
						answersSoFar.forget(code);
						capturedResponses = {};
					}
					currentState = result.newState;
				}
				if (result.newWatcherId !== undefined) {
					watcherId = result.newWatcherId;
					remembered.set(code + '_host', watcherId);
				}
				if (result.newLockStatus !== undefined) {
					bindableGameInfo.locked = result.newLockStatus;
				}
				if (result.newPresentation !== undefined) {
					presentation = result.newPresentation;
				}
				if (result.newTeamMode !== undefined) {
					teamMode = result.newTeamMode;
				}
				if (result.newAutoAdvance !== undefined) {
					autoAdvance = result.newAutoAdvance;
					autoAdvanceEndsAt = performance.now() + (autoAdvance.next?.remaining ?? 0);
				}
				if (result.teamsFormed) {
					teamsFormed = true;
					// The lobby and the team display are the same `HostScreen`, so
					// advancing from one to the other leaves `currentScreen`
					// untouched and the duplicate-click guard below latched on. The
					// screen did move; let the next advance through.
					lastSentScreen = null;
				}
				if (result.newTeamRosters !== undefined) {
					teamRosters = result.newTeamRosters;
					leaveWithoutResults();
				}
				if (result.shouldMarkFinished) {
					finished = true;
					if (openGame.get() === code) openGame.forget();
					if (result.newState !== undefined) gameResults.save(code, result.newState);
				}
				if (result.shouldCloseSocket) {
					socket.close();
				}
				if (result.newPlayerResponses !== undefined) {
					playerResponses = result.newPlayerResponses;
					// Only file it if the room is still on the slide we asked about.
					if (requestedIndex !== undefined && resultsSlideIndex(currentState) === requestedIndex) {
						capturedResponses[requestedIndex] = result.newPlayerResponses;
						answersSoFar.save(code, requestedIndex, result.newPlayerResponses);
					}
				}
			} else if ('MultipleChoice' in newMessage) {
				applyQuestionResult(
					handleMultipleChoiceMessage(newMessage.MultipleChoice, { currentState })
				);
			} else if ('TypeAnswer' in newMessage) {
				applyQuestionResult(handleTypeAnswerMessage(newMessage.TypeAnswer, { currentState }));
			} else if ('Order' in newMessage) {
				applyQuestionResult(handleOrderMessage(newMessage.Order, { currentState }));
			} else if ('Slider' in newMessage) {
				applyQuestionResult(handleSliderMessage(newMessage.Slider, { currentState }));
			} else if ('Scale' in newMessage) {
				applyQuestionResult(handleScaleMessage(newMessage.Scale, { currentState }));
			} else if ('Poll' in newMessage) {
				applyQuestionResult(handlePollMessage(newMessage.Poll, { currentState }));
			} else if ('Pin' in newMessage) {
				applyQuestionResult(handlePinMessage(newMessage.Pin, { currentState }));
			} else if ('FreeText' in newMessage) {
				applyQuestionResult(handleFreeTextMessage(newMessage.FreeText, { currentState }));
			} else if ('Brainstorm' in newMessage) {
				applyQuestionResult(handleBrainstormMessage(newMessage.Brainstorm, { currentState }));
			} else if ('InfoSlide' in newMessage) {
				applyQuestionResult(handleInfoSlideMessage(newMessage.InfoSlide, { currentState }));
			}
		});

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
			if (!quiet && currentState && 'Error' in currentState) return;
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
				currentState = gameResults.load(code) ?? {
					Error: joined ? m.game_ended() : m.code_not_exist()
				};
			} else if (!quiet) {
				currentState = { Error: joined ? m.connection_closed() : m.cannot_connect() };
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

	// The screen the host is currently viewing, sent with each "Next" so the
	// server can ignore a duplicate click made before the new screen rendered.
	let currentScreen = $derived(hostScreenFromState(currentState));
	let screenKey = $derived(JSON.stringify(currentScreen));

	let screensShown = 0;
	$effect.pre(() => {
		if (screenKey !== undefined) screensShown++;
	});
	provideCameBack(() => screensShown <= 1);

	carryOver(
		() => screenKey,
		() => (currentState && 'Slide' in currentState ? currentState.index : undefined)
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

	// Serialized screen of the last "Next" we sent. While the live screen still
	// equals it, the click hasn't taken effect yet, so "Next" stays disabled.
	let lastSentScreen = $state<string | null>(null);

	// Nor can the game start before anyone has joined.
	let lobbyEmpty = $derived(
		currentState !== undefined &&
			'Game' in currentState &&
			'WaitingScreen' in currentState.Game &&
			currentState.Game.WaitingScreen.length === 0
	);

	let nextDisabled = $derived(
		lobbyEmpty || (lastSentScreen !== null && screenKey === lastSentScreen)
	);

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
			closingPodium = undefined;
			return;
		}
		if (nextDisabled || currentScreen === undefined) return;
		if (!sendEvent(JSON.stringify({ Host: { Next: currentScreen } }))) return;
		expectReply();
		lastSentScreen = screenKey;
	}

	function onrequestresponses() {
		requestedIndex = resultsSlideIndex(currentState);
		sendEvent(JSON.stringify({ Host: 'RequestResponses' }));
	}

	// Pull each slide's answers as its results screen comes up, whether or not
	// the host opens the list. Waiting for a click would lose the answers of
	// every slide they clicked past, and this is the last chance to ask.
	$effect(() => {
		const index = resultsSlideIndex(currentState);
		if (index === undefined || capturedResponses[index] !== undefined) return;
		untrack(() => onrequestresponses());
	});

	// The server has "ben" after "Zoe", where nobody looking for one name would.
	const { compare: byName } = new Intl.Collator(getLocale(), { numeric: true });

	setContext<HostResponses>(HOST_RESPONSES, {
		request: () => onrequestresponses(),
		get list() {
			const index = resultsSlideIndex(currentState);
			const answers =
				playerResponses ?? (index === undefined ? undefined : capturedResponses[index]);
			return answers && toSorted(answers, (a, b) => byName(a.name, b.name));
		}
	});

	function onrequestteamrosters() {
		sendEvent(JSON.stringify({ Host: 'RequestTeamRosters' }));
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

	setContext<HostEnd>(HOST_END, (exit) => {
		// The quiz is over already, and its results are behind the podium.
		if (closingPodium) {
			closingPodium = undefined;
			return;
		}
		const sent = sendEvent(JSON.stringify({ Host: 'End' }));
		// With no question finished there are no results either.
		const finished =
			currentState !== undefined &&
			'Slide' in currentState &&
			(currentState.index > 0 ||
				'Leaderboard' in currentState.Slide ||
				resultsSlideIndex(currentState) !== undefined);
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

	setContext<HostTeamRosters>(HOST_TEAM_ROSTERS, {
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

	setContext<HostAutoAdvance>(HOST_AUTO_ADVANCE, {
		get running() {
			return autoAdvance.running;
		},
		set running(running: boolean) {
			// The countdown stops at once; switching back on waits for the
			// server to say when the next advance is.
			autoAdvance = { running, next: null };
			sendEvent(JSON.stringify({ Host: { AutoAdvance: running } }));
		},
		get countdown() {
			const next = autoAdvance.next;
			if (!autoAdvance.running || !next) return undefined;
			if (JSON.stringify(next.screen) !== JSON.stringify(currentScreen)) return undefined;
			return { delay: next.delay, endsAt: autoAdvanceEndsAt };
		}
	});

	function onlock(e: boolean) {
		sendEvent(JSON.stringify({ Host: { Lock: e } }));
	}

	function onkick(name: string) {
		sendEvent(JSON.stringify({ Host: { Kick: name } }));
	}

	onMount(() => {
		const handleKeydown = (e: KeyboardEvent) => {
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
		};

		window.addEventListener('keydown', handleKeydown);

		return () => {
			window.removeEventListener('keydown', handleKeydown);
			closeEvent();
		};
	});
</script>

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
{#if currentState === undefined}
	<Loading />
{:else if 'Error' in currentState}
	<ErrorPage title={currentState.Error} retry={unreachable || elsewhere} />
{:else if 'Game' in currentState}
	{#if 'WaitingScreen' in currentState.Game}
		<Waiting
			{onnext}
			{onlock}
			{onkick}
			{code}
			{nextDisabled}
			players={currentState.Game.WaitingScreen}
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
	{:else if 'Summary' in currentState.Game}
		{@const { stats, player_count, config, options, results, team_mapping } =
			currentState.Game.Summary}
		<Summary
			{stats}
			{player_count}
			{config}
			{options}
			{results}
			{team_mapping}
			{code}
			{capturedResponses}
			origin={getFuizOrigin(code)}
		/>
	{/if}
{:else if 'Slide' in currentState}
	{@const { Slide: slide, index, count } = currentState}
	{@const gameInfo = {
		gameCode: code,
		questionIndex: index,
		questionTotalCount: count,
		nextDisabled
	}}
	{#if 'Leaderboard' in slide && index + 1 === count && hasWinner(slide.Leaderboard.current)}
		<Podium
			{onnext}
			{onlock}
			bind:bindableGameInfo
			{gameInfo}
			standings={slide.Leaderboard.current}
		/>
	{:else if 'Leaderboard' in slide}
		<Leaderboard
			{onnext}
			{onlock}
			bind:bindableGameInfo
			{gameInfo}
			current={slide.Leaderboard.current}
			prior={slide.Leaderboard.prior}
			leaves={closingPodium === undefined}
		/>
	{:else if 'MultipleChoice' in slide}
		{@const {
			MultipleChoice: kind,
			question,
			media,
			answers,
			answered_count: answeredCount,
			results
		} = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="MultipleChoice"
				answerMode={slide.answer_mode}
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'AnswersAnnouncement'}
			<QuestionAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				answers={(answers || []).map((answerContent) => answerContent?.Text)}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={answeredCount || 0}
				{media}
			/>
		{:else if kind === 'AnswersResults'}
			<QuestionStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				answers={zip(answers || [], results || []).map(([answerContent, answerResult]) => ({
					text: answerContent?.Text || '',
					count: answerResult.count,
					correct: answerResult.correct
				}))}
				answeredCount={slide.answer_mode === 'MultipleAnswers' ? answeredCount : undefined}
				{media}
			/>
		{/if}
	{:else if 'TypeAnswer' in slide}
		{@const {
			TypeAnswer: kind,
			question,
			media,
			answers,
			results,
			case_sensitive: caseSensitive
		} = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="TypeAnswer"
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement' && !slide.accept_answers}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<FreeTextAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				mode="OpenEnded"
				maxEntries={1}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count}
				{media}
			/>
		{:else if kind === 'AnswersResults'}
			<TypeAnswerStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				caseSensitive={caseSensitive ?? false}
				questionText={question || ''}
				answers={answers || []}
				results={results || []}
				{media}
			/>
		{/if}
	{:else if 'Order' in slide}
		{@const { Order: kind, question, media, answers, results, axis_labels, answered_count } = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="Order"
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'AnswersAnnouncement'}
			<OrderAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				answers={answers || []}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={answered_count}
				{media}
				axis_labels={{
					from: axis_labels?.from || '',
					to: axis_labels?.to || ''
				}}
			/>
		{:else if kind === 'AnswersResults'}
			<OrderStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				answers={answers || []}
				shown={slide.shown}
				results={results || [0, 0]}
				axis_labels={{
					from: axis_labels?.from || '',
					to: axis_labels?.to || ''
				}}
				{media}
			/>
		{/if}
	{:else if 'Slider' in slide}
		{@const { Slider: kind, question, media, range, unit, correct, tolerance, results } = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="Slider"
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'AnswersAnnouncement'}
			<SliderAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				range={range ?? { min: 0, max: 100, step: 1 }}
				{unit}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count ?? 0}
				{media}
			/>
		{:else if kind === 'AnswersResults'}
			<SliderStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				range={range ?? { min: 0, max: 100, step: 1 }}
				{unit}
				correct={correct ?? 0}
				tolerance={tolerance ?? 0}
				results={results ?? {
					distribution: [],
					average: null,
					correct_count: 0,
					total_count: 0
				}}
				{media}
			/>
		{/if}
	{:else if 'Scale' in slide}
		{@const { Scale: kind, question, media, points, labels, style, results } = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="Scale"
				scaleStyle={style}
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'AnswersAnnouncement'}
			<ScaleAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				points={points ?? []}
				labels={labels ?? {}}
				style={style ?? 'Agreement'}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count ?? 0}
				{media}
			/>
		{:else if kind === 'AnswersResults'}
			<ScaleStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				points={points ?? []}
				labels={labels ?? {}}
				style={style ?? 'Agreement'}
				results={results ?? { counts: [], average: null, total_count: 0, nps: null }}
				{media}
			/>
		{/if}
	{:else if 'Poll' in slide}
		{@const { Poll: kind, question, media, answers, results } = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="Poll"
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'AnswersAnnouncement'}
			<PollAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				answers={(answers ?? []).map((answer) => answer.Text)}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count ?? 0}
				{media}
			/>
		{:else if kind === 'AnswersResults'}
			<PollStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				answers={(answers ?? []).map((answer) => answer.Text)}
				results={results ?? { counts: [], total_count: 0 }}
				{media}
			/>
		{/if}
	{:else if 'Pin' in slide}
		{@const { Pin: kind, question, media, correct_area, results, scored } = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="Pin"
				{scored}
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'AnswersAnnouncement'}
			<PinAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				{media}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count ?? 0}
			/>
		{:else if kind === 'AnswersResults'}
			<PinStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				{media}
				correctShape={correct_area}
				results={results ?? { pins: [], correct_count: null, total_count: 0 }}
			/>
		{/if}
	{:else if 'FreeText' in slide}
		{@const { FreeText: kind, question, media, mode, results } = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="FreeText"
				freeTextMode={mode}
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'AnswersAnnouncement'}
			<FreeTextAnswers
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				mode={mode ?? 'WordCloud'}
				maxEntries={slide.max_entries ?? 1}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count ?? 0}
				{media}
			/>
		{:else if kind === 'AnswersResults'}
			<FreeTextStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				mode={mode ?? 'WordCloud'}
				results={results ?? { entries: [], total_entries: 0, total_count: 0 }}
				{media}
			/>
		{/if}
	{:else if 'Brainstorm' in slide}
		{@const { Brainstorm: kind, question, media, ideas, results } = slide}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionType="Brainstorm"
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{media}
				{gameInfo}
				timeStarted={initialTimer}
				questionText={question || ''}
			/>
		{:else if kind === 'IdeasAnnouncement'}
			<BrainstormIdeas
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				ideas={ideas ?? []}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count ?? 0}
				{media}
			/>
		{:else if kind === 'VotingAnnouncement'}
			<BrainstormVoting
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				ideas={ideas ?? []}
				maxVotes={slide.max_votes ?? 1}
				timeLeft={timer}
				timeStarted={initialTimer}
				answeredCount={slide.answered_count ?? 0}
			/>
		{:else if kind === 'AnswersResults'}
			<BrainstormStatistics
				{onnext}
				{onlock}
				bind:bindableGameInfo
				{gameInfo}
				questionText={question || ''}
				results={results ?? { ideas: [], voter_count: 0, contributor_count: 0 }}
				{media}
			/>
		{/if}
	{:else if 'InfoSlide' in slide}
		<InfoSlideContent
			{onnext}
			{onlock}
			bind:bindableGameInfo
			{gameInfo}
			title={slide.title ?? ''}
			body={slide.body}
			media={slide.media}
			timeLeft={timer}
			timeStarted={initialTimer}
		/>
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
