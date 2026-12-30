<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { on } from 'svelte/events';
	import { browser } from '$app/environment';
	import { env } from '$env/dynamic/public';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import { shownAnswer } from '$lib/answers';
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
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import * as m from '$lib/paraglide/messages.js';
	import { getTextDirection } from '$lib/paraglide/runtime';
	import { type Presentation, setPresentation } from '$lib/presentation.svelte';
	import { isMcqAnswerCorrect } from '$lib/question-types/mcq/shared/correctness';
	import { isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
	import { setPlayerGame } from '$lib/question-types/player/game';
	import { isTypedAnswerCorrect } from '$lib/question-types/type-answer/shared';
	import { remembered } from '$lib/remembered';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { PinPoint } from '$lib/types';
	import { zip } from '$lib/util';
	import type { IncomingMessage, State } from '.';
	import ChooseName from './ChooseName.svelte';
	import Join from './Join.svelte';
	import { forgetSummary, readSummary, writeSummary } from './keptSummary';
	import { withoutLateAnswer } from './lateAnswer';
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
		handleTypeAnswerMessage
	} from './messageHandler';
	import {
		arrived,
		type OwnAnswer,
		ownAnswer,
		readOwnAnswer,
		withOwnAnswer,
		writeOwnAnswer
	} from './ownAnswer';
	import { endsOnPodium, hasPodium, podiumWaits } from './podiumWait';
	import { loadScreens, type Screens } from './screens';
	import { wordDue } from './wordDue';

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

	let currentState = $state<State>();

	/** The game's own screens, which come after the way in. */
	let screens = $state.raw<Screens>();
	// They would hold up the word from the server that asks for a name, so they come after it.
	// A phone that has been in the game before needs them at once.
	let screensWanted = $derived(
		currentState !== undefined || (browser && remembered.get(code + '_play') !== undefined)
	);
	/** Whether the player is at a code or a name, which need none of them. */
	let typing = $derived(
		currentState !== undefined &&
			('Error' in currentState || ('Game' in currentState && 'NameChoose' in currentState.Game))
	);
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

	let points = $state<number>();

	let recapEntries = $state<RecapEntry[]>([]);

	setPlayerGame({
		get code() {
			return code;
		},
		get slideIndex() {
			return currentState && 'Slide' in currentState ? currentState.index : undefined;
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
			return owesAnswer(currentState);
		},
		get inTeam() {
			return teammates.length > 0;
		},
		view(index) {
			recapViewing = owesAnswer(currentState) ? undefined : index;
		}
	});

	/**
	 * Whether the screen is waiting on this player's answer. Each slide type
	 * names its answering phase differently, and the type-answer question takes
	 * answers on the same screen that first shows it.
	 */
	function owesAnswer(state: State | undefined): boolean {
		if (state === undefined || !('Slide' in state)) return false;
		const slide = state.Slide as Record<string, unknown>;
		const phase = Object.values(slide)[0];
		const unanswered = slide.answered === undefined;
		if ('TypeAnswer' in slide) {
			return phase === 'QuestionAnnouncement' && slide.accept_answers === true && unanswered;
		}
		if ('Brainstorm' in slide) {
			return (
				(phase === 'IdeasAnnouncement' && slide.contributed === undefined) ||
				(phase === 'VotingAnnouncement' && unanswered)
			);
		}
		return phase === 'AnswersAnnouncement' && unanswered;
	}

	/** Names the screen the game is on, so a new one can be told from an update to this one. */
	function screenKey(state: State | undefined): string {
		if (state === undefined) return '';
		if ('Slide' in state) {
			const [kind, phase] = Object.entries(state.Slide)[0] ?? [];
			return `${state.index}:${kind}:${typeof phase === 'string' ? phase : ''}`;
		}
		if ('Game' in state) return Object.keys(state.Game)[0] ?? '';
		return 'Error';
	}

	let screen = $derived(screenKey(currentState));

	/** Whether this question has the player's answer, which brings another screen as well. */
	function hasAnswered(state: State | undefined): boolean {
		if (state === undefined || !('Slide' in state)) return false;
		const slide = state.Slide as Record<string, unknown>;
		return Object.values(slide)[0] === 'IdeasAnnouncement'
			? slide.contributed !== undefined
			: slide.answered !== undefined;
	}

	carryOver(
		() => `${screen}:${hasAnswered(currentState)}`,
		() => sceneOf(currentState)
	);

	/** A question, the way into the game, or the last scores and the results after them. */
	function sceneOf(state: State | undefined): number | string | undefined {
		if (state === undefined || 'Error' in state) return undefined;
		if ('Slide' in state) return state.index;
		return 'Summary' in state.Game ? state.Game.Summary.config.slides.length - 1 : 'lobby';
	}

	// The form for the code stays while a code typed into it is being tried.
	// svelte-ignore state_referenced_locally
	let fromForm = $state(typed);
	$effect(() => {
		if (currentState && 'Error' in currentState) fromForm = true;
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
		if (owesAnswer(currentState)) {
			untrack(() => {
				recapViewing = undefined;
			});
		}
	});

	let leaderboardName = $state('');

	let teammates = $state<string[]>([]);

	let presentation = $state<Presentation>();
	setPresentation(() => presentation);

	let showAnswers = $state(false);

	let name = $derived((leaderboardName ? leaderboardName + ' - ' : '') + (setName ?? m.you()));

	let sendEvent = $state<(data: string) => void>(() => {});

	/** Whether the summary has to wait for the podium on the host's screen. */
	let podiumFirst = $state(false);

	/** What there was to pick from on the slide that `entry` sums up, while it is still known. */
	function choicesOf(state: State | undefined, entry: RecapEntry): RecapEntry['choices'] {
		if (!state || !('Slide' in state) || state.index !== entry.index) return undefined;
		if (!('MultipleChoice' in state.Slide) || !state.Slide.results) return undefined;
		const { answers, results } = state.Slide;
		return results.map(({ correct }, i) => {
			const answer = answers?.[i];
			return { text: '', ...(answer && shownAnswer(answer, i)), correct };
		});
	}

	/** Adopts a handler's new state, if it produced one. */
	function apply(result: { newState?: State }) {
		if (result.newState !== undefined) {
			currentState = result.newState;
		}
	}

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

	// What the player answered on the question being played, for when the page or the
	// connection has to start over.
	let kept: OwnAnswer | undefined = browser ? readOwnAnswer() : undefined;

	function keep(answer: OwnAnswer | undefined) {
		kept = answer;
		writeOwnAnswer(answer);
	}

	/** The last answer as it went to the server. */
	let sentAnswer: string | undefined;

	/** Whether that one may have been lost with the connection. */
	let unsure = false;

	/** Whether the screen is still from before the connection dropped. */
	let behind = false;

	/** Whether an answer was given on such a screen, which waits to hear if it is still asked for. */
	let held = false;

	function doubtAnswer() {
		unsure = kept !== undefined && !arrived(kept, Date.now());
	}

	$effect(() => {
		const answer = ownAnswer(code, currentState, kept, Date.now());
		if (answer === undefined) return;
		// Until it goes out it isn't stored: after a refresh it would pass for sent.
		if (held) kept = answer;
		else keep(answer);
	});

	$effect(() => {
		if (currentState && 'Game' in currentState && 'Summary' in currentState.Game) {
			writeSummary({
				code,
				state: currentState,
				recap: recapEntries,
				name: setName,
				team: leaderboardName
			});
		}
	});

	/** Shows what is left of a game that is over: its results if this tab has them. */
	function showOver(problem: string) {
		reconnecting = false;
		const summary = readSummary(code);
		if (summary) {
			podiumFirst = false;
			recapEntries = summary.recap;
			setName = summary.name;
			leaderboardName = summary.team ?? '';
			currentState = summary.state;
		} else {
			currentState = { Error: problem };
		}
	}

	/** Gives up on the connection now open for a new one. */
	let startOver = () => {};

	/** Whether the server has said anything about this game yet. */
	let everHeard = false;

	/** Forgets the last game, for a player going from one straight to another. */
	function startAfresh() {
		setName = undefined;
		currentState = undefined;
		points = undefined;
		leaderboardName = '';
		teammates = [];
		recapEntries = [];
		presentation = undefined;
		showAnswers = false;
		podiumFirst = false;
		everHeard = false;
		wantedName = undefined;
		sentAnswer = undefined;
		unsure = false;
		held = false;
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
		// Until the server has said where the game is now, what is on screen is from before
		// the drop: an answer in it may never have arrived.
		let stale = attempt > 0;
		behind = stale;
		if (!stale) startAfresh();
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

		/** Whether the server has said who this player is. */
		let named = false;
		/** Whether the server has said what to show. */
		let settled = false;
		let silence: ReturnType<typeof setTimeout> | undefined;

		// The server says nothing to someone without a name once the game is locked, and
		// nothing to anyone about a game it has forgotten.
		async function explainSilence() {
			const status = await checkGame(code);
			if (intentionallyClosed || handled || finished || settled) return;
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
				currentState = { Error: m.game_locked() };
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
		function expectWord(message: IncomingMessage) {
			clearTimeout(overdue);
			const due = wordDue(message);
			if (due === undefined) return;
			const waiting = screen;
			overdue = setTimeout(() => {
				if (screen === waiting) startAgain();
			}, due + SILENCE_MS);
		}

		// Coming back is mostly too quick to mention.
		const slow = setTimeout(() => {
			if (stale && !handled && !(currentState && 'Error' in currentState)) reconnecting = true;
		}, SLOW_MS);

		// Listen for messages
		socket.addEventListener('message', (event) => {
			const newMessage: IncomingMessage = JSON.parse(event.data);
			heard = true;
			everHeard = true;
			// Counted from the last word, as a long game's recap may take a slow phone a while.
			clearTimeout(silence);
			if (!settled) silence = setTimeout(explainSilence, SILENCE_MS);
			const shown = currentState;
			const known = stale ? undefined : currentState;

			const {
				index: previousIndex = 0,
				count: previousCount = 1,
				score: previousScore = points || 0
			} = known && 'Slide' in known ? known : {};

			if ('Game' in newMessage) {
				if ('NameError' in Object(newMessage.Game) || 'NameAssign' in Object(newMessage.Game)) {
					wantedName = undefined;
				}
				const result = handleGameMessage(newMessage.Game, {
					code,
					currentState: known,
					watcherId,
					previousIndex,
					previousCount,
					previousScore
				});

				if ('NameAssign' in Object(newMessage.Game)) named = true;
				// Someone coming back is told their team ahead of their name, and only then what
				// is on: a question, more often than the teams.
				const early = 'FindTeam' in Object(newMessage.Game) && !named;

				if (result.newState !== undefined && !early) {
					// Coming back to a game that is over, the podium has been and gone.
					podiumFirst =
						endsOnPodium(known, result.newState) || (known === undefined && podiumWaits(code));
					currentState = result.newState;
				}
				if (result.newWatcherId !== undefined) {
					watcherId = result.newWatcherId;
					remembered.set(code + '_play', watcherId);
				}
				if (result.newSetName !== undefined) {
					setName = result.newSetName;
				}
				if (result.newLeaderboardName !== undefined) {
					leaderboardName = result.newLeaderboardName;
				}
				if (result.newTeammates !== undefined) {
					teammates = result.newTeammates;
				}
				if (result.newPoints !== undefined) {
					points = result.newPoints;
				}
				if (result.newPresentation !== undefined) {
					presentation = result.newPresentation;
				}
				if (result.newShowAnswers !== undefined) {
					showAnswers = result.newShowAnswers;
				}
				if (result.newRecap !== undefined) {
					const before = recapEntries;
					recapEntries = result.newRecap.map((entry) => ({
						...entry,
						choices: before.find(({ index }) => index === entry.index)?.choices
					}));
				}
				if (result.recapEntry !== undefined) {
					const entry = { ...result.recapEntry, choices: choicesOf(known, result.recapEntry) };
					recapEntries = [
						...recapEntries.filter((existing) => existing.index !== entry.index),
						entry
					].sort((a, b) => a.index - b.index);
				}
				if (result.shouldMarkFinished) {
					finished = true;
					// Back in under a new name, the question can be answered again.
					if (newMessage.Game === 'Kicked') keep(undefined);
				}
				if (result.shouldCloseSocket) {
					socket.close();
				}
			} else if ('MultipleChoice' in newMessage) {
				const result = handleMultipleChoiceMessage(newMessage.MultipleChoice, {
					currentState: known,
					previousIndex,
					previousCount,
					previousScore
				});
				if (result.newState !== undefined) {
					currentState = result.newState;
				}
			} else if ('TypeAnswer' in newMessage) {
				const result = handleTypeAnswerMessage(newMessage.TypeAnswer, {
					currentState: known,
					previousIndex,
					previousCount,
					previousScore
				});
				if (result.newState !== undefined) {
					currentState = result.newState;
				}
			} else if ('Order' in newMessage) {
				apply(
					handleOrderMessage(newMessage.Order, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			} else if ('Slider' in newMessage) {
				apply(
					handleSliderMessage(newMessage.Slider, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			} else if ('Scale' in newMessage) {
				apply(
					handleScaleMessage(newMessage.Scale, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			} else if ('Poll' in newMessage) {
				apply(
					handlePollMessage(newMessage.Poll, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			} else if ('Pin' in newMessage) {
				apply(
					handlePinMessage(newMessage.Pin, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			} else if ('FreeText' in newMessage) {
				apply(
					handleFreeTextMessage(newMessage.FreeText, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			} else if ('Brainstorm' in newMessage) {
				apply(
					handleBrainstormMessage(newMessage.Brainstorm, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			} else if ('InfoSlide' in newMessage) {
				apply(
					handleInfoSlideMessage(newMessage.InfoSlide, {
						currentState: known,
						previousIndex,
						previousCount,
						previousScore
					})
				);
			}

			if (currentState !== shown && currentState !== undefined) {
				stale = false;
				behind = false;
				if (!settled && !('Error' in currentState)) {
					// Codes are handed out again: this is a new game, and the last one's results
					// are no longer what its code stands for. A game that is over sends them anew.
					forgetSummary(code);
				}
				settled = true;
				clearTimeout(silence);
				// Nothing can be answered before the screen is the game's own again.
				reconnecting = false;
				if ('Game' in currentState && 'NameChoose' in currentState.Game) {
					// New to this game, whatever an earlier one with the same code left behind
					keep(undefined);
					const sent =
						shown && 'Game' in shown && 'NameChoose' in shown.Game && shown.Game.NameChoose.sending;
					if (known === undefined && wantedName !== undefined) {
						// The name got lost with the last connection.
						requestName(wantedName, true);
					} else if (known === undefined && sent) {
						currentState = { Game: { NameChoose: { sending: false, error: m.cannot_connect() } } };
					}
				} else if (
					'Slide' in currentState &&
					!(known && 'Slide' in known && known.index === currentState.index)
				) {
					const asked = owesAnswer(currentState);
					// It never went out, so the results have to do without it.
					if (held && !asked) keep(undefined);
					currentState = withOwnAnswer(code, currentState, kept, Date.now());
					if ((unsure || held) && asked && !owesAnswer(currentState) && kept && sentAnswer) {
						keep({ ...kept, at: Date.now() });
						sendEvent(sentAnswer);
					}
					unsure = false;
				}
				held = false;
				currentState = withoutLateAnswer(currentState);
			}
			expectWord(newMessage);
		});

		let intentionallyClosed = false;

		socket.addEventListener('close', (closeEvent) => {
			if (!intentionallyClosed && !handled && closeEvent.code === 4141) {
				// Joining again takes the game back from the other tab.
				finished = true;
				reconnecting = false;
				currentState = { Error: m.open_elsewhere() };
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
			doubtAnswer();

			const joined = opened || everHeard;
			// Behind a notice that the connection is lost, trying again is quiet.
			const quiet = currentState !== undefined && 'Error' in currentState;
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
				currentState = { Error: joined ? m.connection_lost_join() : m.cannot_connect() };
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
			if (glance || over || reconnecting || currentState === undefined) return;
			// An answer from before the phone was put away went out over a good connection.
			if (!away) doubtAnswer();
			else if (!behind) unsure = false;
			disconnect();
			connectServer(gameCode, 1);
		});
		return () => {
			unlisten();
			stop();
		};
	});

	// Once the game is over there is nothing to stay awake for.
	let over = $derived(
		currentState !== undefined &&
			('Error' in currentState || ('Game' in currentState && 'Summary' in currentState.Game))
	);
	$effect(() => {
		if (!over) return keepAwake();
	});

	/** The name asked for, until the server has said something about it. */
	let wantedName: string | undefined;

	/** `again` when the first request got no reply. A second one that doesn't is given up. */
	function requestName(name: string, again = false) {
		wantedName = again ? undefined : name;
		const asking: State = {
			Game: {
				NameChoose: {
					sending: true,
					error: ''
				}
			}
		};
		currentState = asking;
		const request = currentState;
		const tryAgain = startOver;
		sendEvent(JSON.stringify({ Unassigned: { NameRequest: name } }));
		// Either the name or its reply got lost, or the game was locked meanwhile, which
		// some servers don't say. A new connection tells which.
		setTimeout(() => {
			if (currentState === request) tryAgain();
		}, SILENCE_MS);
	}

	function submit(answer: Record<string, unknown>) {
		sentAnswer = JSON.stringify({ Player: answer });
		// Sent now, it would count for whatever question the game has got to meanwhile.
		if (behind) held = true;
		else sendEvent(sentAnswer);
	}

	function sendAnswer(index: number) {
		if (currentState && 'Slide' in currentState && 'MultipleChoice' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: index
				}
			};
		}

		submit({ IndexAnswer: index });
	}

	function sendIndexArrayAnswer(indices: number[]) {
		const uniqueIndices = Array.from(new Set(indices));

		if (currentState && 'Slide' in currentState && 'MultipleChoice' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: uniqueIndices
				}
			};
		}

		submit({ IndexArrayAnswer: uniqueIndices });
	}

	function sendStringAnswer(text: string) {
		if (currentState && 'Slide' in currentState && 'TypeAnswer' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: text
				}
			};
		}

		submit({ StringAnswer: text });
	}

	function sendStringArrayAnswer(texts: string[]) {
		if (currentState && 'Slide' in currentState && 'Order' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: texts
				}
			};
		}

		submit({ StringArrayAnswer: texts });
	}

	function sendNumberAnswer(value: number) {
		if (
			currentState &&
			'Slide' in currentState &&
			('Slider' in currentState.Slide || 'Scale' in currentState.Slide)
		) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: value
				}
			};
		}

		submit({ NumberAnswer: value });
	}

	function sendPointAnswer(point: PinPoint) {
		if (currentState && 'Slide' in currentState && 'Pin' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: point
				}
			};
		}

		submit({ PointAnswer: point });
	}

	function sendPollAnswer(index: number) {
		if (currentState && 'Slide' in currentState && 'Poll' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: index
				}
			};
		}

		submit({ IndexAnswer: index });
	}

	function sendFreeTextAnswer(entries: string[]) {
		if (currentState && 'Slide' in currentState && 'FreeText' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: entries
				}
			};
		}

		submit({ StringArrayAnswer: entries });
	}

	function sendBrainstormIdeas(ideas: string[]) {
		if (currentState && 'Slide' in currentState && 'Brainstorm' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					contributed: ideas
				}
			};
		}

		submit({ StringArrayAnswer: ideas });
	}

	function sendBrainstormVotes(indices: number[]) {
		if (currentState && 'Slide' in currentState && 'Brainstorm' in currentState.Slide) {
			currentState = {
				...currentState,
				Slide: {
					...currentState.Slide,
					answered: indices
				}
			};
		}

		submit({ IndexArrayAnswer: indices });
	}

	function sendSearchTeammate(query: string) {
		sendEvent(JSON.stringify({ Player: { SearchTeammate: query } }));
	}

	function sendDeselectTeammate(name: string) {
		sendEvent(JSON.stringify({ Player: { DeselectTeammate: name } }));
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
<Announcer prompt={owesAnswer(currentState) ? m.time_to_answer() : ''}>
{#if currentState === undefined && !fromForm}
	<Loading />
{:else if currentState === undefined || 'Error' in currentState}
	<!-- Whatever went wrong, the way back is a code: another one, or this one again. -->
	<Join {code} joining={currentState === undefined} problem={currentState?.Error} />
{:else if 'Game' in currentState && 'NameChoose' in currentState.Game}
	{const { sending, error: errorMessage } = $derived(currentState.Game.NameChoose)}
	<ChooseName setName={requestName} {sending} {errorMessage} />
{:else if screens === undefined}
	<Loading />
{:else if 'Game' in currentState}
	{const { AwaitPodium, ChooseTeammates, FindTeam, Summary, WaitingMobile } = $derived(screens)}
	{const game = $derived(currentState.Game)}
	{#if 'WaitingScreen' in game}
		<WaitingMobile {name} />
	{:else if 'Summary' in game}
		{const { score, points, config } = $derived(game.Summary)}
		{#snippet summary()}
			<Summary name={setName && name} {score} recap={recapEntries} {points} {config} />
		{/snippet}
		{#if podiumFirst && score}
			<AwaitPodium place={score.position} {name} score={score.points}>
				{@render summary()}
			</AwaitPodium>
		{:else}
			{@render summary()}
		{/if}
	{:else if 'FindTeam' in game}
		<FindTeam {name} teamName={game.FindTeam} {teammates} />
	{:else if 'TeammatePicker' in game}
		<ChooseTeammates
			{name}
			selected={game.TeammatePicker.selected}
			suggestions={game.TeammatePicker.suggestions}
			notFound={game.TeammatePicker.notFound}
			ownName={setName}
			max_selection={game.TeammatePicker.max_selection}
			onsearch={sendSearchTeammate}
			ondeselect={sendDeselectTeammate}
		/>
	{/if}
{:else if 'Slide' in currentState}
	{const {
		MultipleAnswersResult,
		PinBoard,
		BrainstormIdeas,
		BrainstormVoting,
		FreeTextAnswers,
		InfoSlideContent,
		Answers,
		OrderAnswers,
		PinAnswers,
		PollAnswers,
		ScaleAnswers,
		SliderAnswers,
		TypeAnswerQuestion,
		AwaitPodium,
		Leaderboard,
		OwnAnswer,
		AnswerTile,
		Question,
		Recorded,
		Result,
		SlideAnnouncement,
		WaitingOthers
	} = $derived(screens)}
	{const { Slide: slide, index, count, score, explanation } = $derived(currentState)}
	{#snippet ownAnswerShown()}
		<OwnAnswer {slide} {showAnswers} />
	{/snippet}
	{#if 'MultipleChoice' in slide}
		{const { MultipleChoice: kind, question, answers, media, results, answered, answer_mode } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement {name} {score} questionType="MultipleChoice" answerMode={answer_mode} pointsAwarded={slide.points_awarded ?? 0} />
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'AnswersAnnouncement'}
			{#if answered === undefined}
				<Answers
					onanswer={sendAnswer}
					onarrayanswer={sendIndexArrayAnswer}
					answerMode={answer_mode}
					questionText={question || ''}
					{media}
					{name}
					{score}
					{showAnswers}
					answers={answers || []}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
				{#if answer_mode === 'MultipleAnswers' && answered !== undefined}
					<MultipleAnswersResult
						{name}
						{score}
						{explanation}
						questionText={question || ''}
						answers={answers || []}
						results={results || []}
						{answered}
					/>
				{:else}
					<Result
						{name}
						{score}
						{explanation}
						questionText={question || ''}
						answered={answered !== undefined}
						correct={isMcqAnswerCorrect(answered, results, answer_mode)}
					>
						{@render ownAnswerShown()}
						{#snippet correctAnswer()}
							{#each answers ?? [] as answer, i (i)}
								{#if results?.[i]?.correct}
									<p><AnswerTile index={i} answer={answer && shownAnswer(answer, i)} /></p>
								{/if}
							{/each}
						{/snippet}
					</Result>
				{/if}
		{/if}
	{:else if 'Score' in slide}
		{const { points, position, behind, next, tied } = $derived(slide.Score)}
		{const final = $derived(index + 1 === count)}
		{#snippet leaderboard()}
			<Leaderboard {name} score={points} {position} {behind} {next} {tied} {final} earned={recapEntries.find((entry) => entry.index === index)?.points} />
		{/snippet}
		{#if final && hasPodium(slide.Score)}
			<AwaitPodium place={slide.Score.position} {name} score={points}>
				{@render leaderboard()}
			</AwaitPodium>
		{:else}
			{@render leaderboard()}
		{/if}
	{:else if 'TypeAnswer' in slide}
		{const {
			TypeAnswer: kind,
			question,
			answers,
			media,
			answered,
			accept_answers,
			case_sensitive
		} = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement {name} {score} questionType="TypeAnswer" pointsAwarded={slide.points_awarded ?? 0} />
		{:else if kind === 'QuestionAnnouncement'}
			{#if answered === undefined}
				{#if accept_answers}
					<TypeAnswerQuestion
						onanswer={sendStringAnswer}
						{name}
						{score}
						{media}
						questionText={question || ''}
					/>
				{:else}
					<Question {name} {score} {media} questionText={question || ''} />
				{/if}
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Result
				{name}
				{score}
				{explanation}
				questionText={question || ''}
				answered={answered !== undefined}
				correct={isTypedAnswerCorrect(answered, answers, case_sensitive ?? false)}
			>
				{@render ownAnswerShown()}
				{#snippet correctAnswer()}
					{#each answers ?? [] as answer, i (i)}
						<p><bdi>{answer}</bdi></p>
					{/each}
				{/snippet}
			</Result>
		{/if}
	{:else if 'Order' in slide}
		{const { Order: kind, question, answers, media, answered, axis_labels } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement {name} {score} questionType="Order" pointsAwarded={slide.points_awarded ?? 0} />
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'AnswersAnnouncement'}
			{#if answered === undefined}
				<OrderAnswers
					onanswer={sendStringArrayAnswer}
					questionText={question || ''}
					{media}
					{name}
					{score}
					{showAnswers}
					answers={answers || []}
					axisLabels={axis_labels ?? {}}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Result
				{name}
				{score}
				{explanation}
				questionText={question || ''}
				answered={answered !== undefined}
				correct={answered === undefined || answers === undefined
					? false
					: answers.length === answered.length && zip(answers, answered).every(([a, b]) => a === b)}
			>
				{@render ownAnswerShown()}
				{#snippet correctAnswer()}
					<ol dir={getTextDirection()}>
						{#each answers ?? [] as item, i (i)}
							<li><bdi><Formatted text={item} /></bdi></li>
						{/each}
					</ol>
				{/snippet}
			</Result>
		{/if}
	{:else if 'Slider' in slide}
		{const { Slider: kind, question, media, range, unit, answered, correct, tolerance } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement {name} {score} questionType="Slider" pointsAwarded={slide.points_awarded ?? 0} />
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'AnswersAnnouncement'}
			{#if answered === undefined}
				<SliderAnswers
					onanswer={sendNumberAnswer}
					questionText={question || ''}
					{media}
					{name}
					{score}
					{showAnswers}
					range={range ?? { min: 0, max: 100, step: 1 }}
					{unit}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Result
				{name}
				{score}
				{explanation}
				questionText={question || ''}
				answered={answered !== undefined}
				correct={answered !== undefined &&
					correct !== undefined &&
					Math.abs(answered - correct) <= (tolerance ?? 0) + (range?.step ?? 1) * 1e-6}
				isExact={answered === correct}
			>
				{@render ownAnswerShown()}
				{#snippet correctAnswer()}
					{#if correct !== undefined}
						{formatSliderValue(correct, range ?? { min: 0, max: 100, step: 1 }, unit)}
						{#if tolerance}
							± {formatSliderValue(tolerance, range ?? { min: 0, max: 100, step: 1 }, unit)}
						{/if}
					{/if}
				{/snippet}
			</Result>
		{/if}
	{:else if 'Scale' in slide}
		{const { Scale: kind, question, media, points, labels, style, answered } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{name}
				{score}
				questionType="Scale"
				scaleStyle={style}
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'AnswersAnnouncement'}
			{#if answered === undefined}
				<ScaleAnswers
					onanswer={sendNumberAnswer}
					questionText={question || ''}
					{media}
					{name}
					{score}
					{showAnswers}
					points={points ?? []}
					labels={labels ?? {}}
					style={style ?? 'Agreement'}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				answer={ownAnswerShown}
			/>
		{/if}
	{:else if 'Poll' in slide}
		{const { Poll: kind, question, media, answers, answered } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement {name} {score} questionType="Poll" pointsAwarded={slide.points_awarded ?? 0} />
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'AnswersAnnouncement'}
			{#if answered === undefined}
				<PollAnswers
					onanswer={sendPollAnswer}
					questionText={question || ''}
					{media}
					{name}
					{score}
					{showAnswers}
					answers={answers ?? []}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				answer={ownAnswerShown}
			/>
		{/if}
	{:else if 'Pin' in slide}
		{const { Pin: kind, question, media, answered, scored, correct_area } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{name}
				{score}
				questionType="Pin"
				{scored}
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'AnswersAnnouncement'}
			{#if answered === undefined}
				<PinAnswers
					onanswer={sendPointAnswer}
					questionText={question || ''}
					{media}
					{name}
					{score}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			{#if correct_area}
				<!-- A wrong pin is shown against the target, so the target only gets
				     a board of its own when there is no pin. -->
				{#snippet pinTarget()}
					<div class="pin-answer">
						<PinBoard {media} shape={correct_area} showShape hug />
					</div>
				{/snippet}
				<Result
					{name}
					{score}
					{explanation}
					questionText={question || ''}
					answered={answered !== undefined}
					correct={isPinOnTarget(answered, correct_area)}
					correctAnswer={answered === undefined ? pinTarget : undefined}
				>
					{@render ownAnswerShown()}
				</Result>
			{:else}
				<Recorded
					{name}
					{score}
					questionText={question || ''}
					answered={answered !== undefined}
					answer={ownAnswerShown}
				/>
			{/if}
		{/if}
	{:else if 'FreeText' in slide}
		{const { FreeText: kind, question, media, mode, answered } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement
				{name}
				{score}
				questionType="FreeText"
				freeTextMode={mode}
				pointsAwarded={slide.points_awarded ?? 0}
			/>
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'AnswersAnnouncement'}
			{#if answered === undefined}
				<FreeTextAnswers
					onanswer={sendFreeTextAnswer}
					questionText={question || ''}
					{media}
					{name}
					{score}
					{showAnswers}
					mode={mode ?? 'WordCloud'}
					maxEntries={slide.max_entries ?? 1}
					maxEntryLength={slide.max_entry_length ?? 200}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				answer={ownAnswerShown}
			/>
		{/if}
	{:else if 'Brainstorm' in slide}
		{const { Brainstorm: kind, question, media, ideas, answered, contributed } = $derived(slide)}
		{#if kind === 'SlideAnnouncement'}
			<SlideAnnouncement {name} {score} questionType="Brainstorm" pointsAwarded={slide.points_awarded ?? 0} />
		{:else if kind === 'QuestionAnnouncement'}
			<Question {name} {score} {media} questionText={question || ''} />
		{:else if kind === 'IdeasAnnouncement'}
			{#if contributed === undefined}
				<BrainstormIdeas
					onanswer={sendBrainstormIdeas}
					questionText={question || ''}
					media={showAnswers ? media : undefined}
					{name}
					{score}
					maxIdeas={slide.max_ideas ?? 1}
					maxIdeaLength={slide.max_idea_length ?? 200}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'VotingAnnouncement'}
			{#if answered === undefined}
				<BrainstormVoting
					onanswer={sendBrainstormVotes}
					questionText={question || ''}
					{name}
					{score}
					ideas={ideas ?? []}
					maxVotes={slide.max_votes ?? 1}
				/>
			{:else}
				<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={contributed !== undefined || answered !== undefined}
				answer={ownAnswerShown}
			/>
		{/if}
	{:else if 'InfoSlide' in slide}
		<InfoSlideContent
			{name}
			{score}
			title={slide.title ?? ''}
			body={slide.body}
			media={slide.media}
			{showAnswers}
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

	.pin-answer {
		--board-max-height: 30dvh;
		margin-top: 0.4em;
	}
</style>
