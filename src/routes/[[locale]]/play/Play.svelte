<script lang="ts">
	import { setContext, tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { env } from '$env/dynamic/public';
	import Loading from '$lib/feedback/Loading.svelte';
	import MultipleAnswersResult from '$lib/feedback/MultipleAnswersResult.svelte';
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
	import PinBoard from '$lib/game/PinBoard.svelte';
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import * as m from '$lib/paraglide/messages.js';
	import { type Presentation, setPresentation } from '$lib/presentation.svelte';
	import BrainstormIdeas from '$lib/question-types/brainstorm/player/Ideas.svelte';
	import BrainstormVoting from '$lib/question-types/brainstorm/player/Voting.svelte';
	import FreeTextAnswers from '$lib/question-types/free-text/player/Answers.svelte';
	import InfoSlideContent from '$lib/question-types/info-slide/player/Content.svelte';
	import Answers from '$lib/question-types/mcq/player/Answers.svelte';
	import { isMcqAnswerCorrect } from '$lib/question-types/mcq/shared/correctness';
	import OrderAnswers from '$lib/question-types/order/player/Answers.svelte';
	import PinAnswers from '$lib/question-types/pin/player/Answers.svelte';
	import { isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
	import PollAnswers from '$lib/question-types/poll/player/Answers.svelte';
	import ScaleAnswers from '$lib/question-types/scale/player/Answers.svelte';
	import SliderAnswers from '$lib/question-types/slider/player/Answers.svelte';
	import TypeAnswerQuestion from '$lib/question-types/type-answer/player/Question.svelte';
	import { remembered } from '$lib/remembered';
	import { getPointsAwarded, type PinPoint } from '$lib/types';
	import { isolate, zip } from '$lib/util';
	import type { IncomingMessage, State } from '.';
	import AwaitPodium from './AwaitPodium.svelte';
	import ChooseName from './ChooseName.svelte';
	import ChooseTeammates from './ChooseTeammates.svelte';
	import FindTeam from './FindTeam.svelte';
	import Join from './Join.svelte';
	import { forgetSummary, readSummary, writeSummary } from './keptSummary';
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
	import Question from './Question.svelte';
	import Recorded from './Recorded.svelte';
	import Result from './Result.svelte';
	import SlideAnnouncement from './SlideAnnouncement.svelte';
	import Summary from './Summary.svelte';
	import WaitingMobile from './WaitingMobile.svelte';
	import WaitingOthers from './WaitingOthers.svelte';

	/** How long coming back to the game may take before the screen mentions it. */
	const SLOW_MS = 1_500;

	/** How long out of sight is enough for a phone to have cut the connection. */
	const AWAY_MS = 5_000;

	let currentState = $state<State>();

	let setName = $state<string>();

	let points = $state<number>();

	let { code }: { code: string } = $props();

	setContext('gameCode', () => code);
	setContext('slideIndex', () =>
		currentState && 'Slide' in currentState ? currentState.index : undefined
	);

	let recapEntries = $state<RecapEntry[]>([]);

	// The server says what each question is worth only as it comes up, so whether the game
	// has points at all is known from the first one worth any.
	let hasPoints = $state(false);
	// A game that keeps its scores to itself leaves the points out of the recap.
	let hidesScores = $derived(
		recapEntries.length > 0 && recapEntries.every((entry) => typeof entry.points !== 'number')
	);
	setContext(
		'hasPoints',
		() =>
			!hidesScores &&
			(hasPoints ||
				recapEntries.some((entry) => entry.graded) ||
				(currentState !== undefined && 'score' in currentState && currentState.score > 0))
	);
	$effect(() => {
		if (!currentState || !('Slide' in currentState)) return;
		const slide = currentState.Slide;
		if ('points_awarded' in slide && (slide.points_awarded ?? 0) > 0) hasPoints = true;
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

	// Whether the summary has to wait for a podium, which the host's screen shows
	// ahead of its own when the quiz ends on a slide without scores, like a poll.
	let podiumFirst = $state(false);

	function endsOnPodium(next: State): boolean {
		if (!('Game' in next && 'Summary' in next.Game)) return false;
		if (currentState === undefined || !('Slide' in currentState)) return false;
		if ('Score' in currentState.Slide) return false;
		const { score, config } = next.Game.Summary;
		return hasPodium(score) && config.slides.some((slide) => getPointsAwarded(slide) > 0);
	}

	/** Nobody gets a podium for nothing, which a leader without points gives away. */
	function hasPodium(
		score: { points: number; position?: number } | undefined
	): score is { points: number; position: number } {
		return score?.position !== undefined && (score.position > 0 || score.points > 0);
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

	/** Lets go of an answer that may have been lost with the connection, so it is asked again. */
	function doubtAnswer() {
		if (kept !== undefined && !arrived(kept, Date.now())) keep(undefined);
	}

	$effect(() => {
		const answer = ownAnswer(code, currentState, kept, Date.now());
		if (answer !== undefined) keep(answer);
	});

	$effect(() => {
		if (currentState && 'Game' in currentState && 'Summary' in currentState.Game) {
			writeSummary({ code, state: currentState, recap: recapEntries });
		}
	});

	/** Shows what is left of a game that is over: its results if this tab has them. */
	function showOver(problem: string) {
		reconnecting = false;
		const summary = readSummary(code);
		if (summary) {
			podiumFirst = false;
			recapEntries = summary.recap;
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
		hasPoints = false;
		points = undefined;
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
		// Until the server has said where the game is now, what is on screen is from before
		// the drop: an answer in it may never have arrived.
		let stale = attempt > 0;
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

		/** Whether the server has said what to show. */
		let settled = false;
		let silence: ReturnType<typeof setTimeout> | undefined;

		// The server says nothing to someone without a name once the game is locked, and
		// nothing to anyone about a game it has forgotten.
		async function explainSilence() {
			const asked = currentState;
			const status = await checkGame(code);
			if (intentionallyClosed || handled || finished || currentState !== asked) return;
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

		startOver = () => {
			if (intentionallyClosed || handled || finished) return;
			socket.close();
			dropped();
		};

		// Coming back is mostly too quick to mention.
		const slow = setTimeout(() => {
			if (stale && !handled && !(currentState && 'Error' in currentState)) reconnecting = true;
		}, SLOW_MS);

		// Listen for messages
		socket.addEventListener('message', (event) => {
			let newMessage: IncomingMessage = JSON.parse(event.data);
			heard = true;
			everHeard = true;
			silence ??= setTimeout(() => {
				if (!settled) explainSilence();
			}, SILENCE_MS);
			const shown = currentState;
			const known = stale ? undefined : currentState;

			let {
				index: previousIndex = 0,
				count: previousCount = 1,
				score: previousScore = points || 0
			} = known && 'Slide' in known ? known : {};

			if ('Game' in newMessage) {
				const result = handleGameMessage(newMessage.Game, {
					code,
					currentState: known,
					watcherId,
					previousIndex,
					previousCount,
					previousScore
				});

				if (result.newState !== undefined) {
					// Coming back to a game that is over, the podium has been and gone.
					podiumFirst = known !== undefined && endsOnPodium(result.newState);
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
					recapEntries = result.newRecap;
				}
				const entry = result.recapEntry;
				if (entry !== undefined) {
					recapEntries = [
						...recapEntries.filter((existing) => existing.index !== entry.index),
						entry
					].sort((a, b) => a.index - b.index);
				}
				if (result.shouldMarkFinished) {
					finished = true;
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
				if (!settled && !('Error' in currentState)) {
					// Codes are handed out again: this is a new game, and the last one's results
					// are no longer what its code stands for. A game that is over sends them anew.
					forgetSummary(code);
				}
				settled = true;
				// Nothing can be answered before the screen is the game's own again.
				reconnecting = false;
				if ('Game' in currentState && 'NameChoose' in currentState.Game) {
					// New to this game, whatever an earlier one with the same code left behind
					keep(undefined);
				} else if (
					'Slide' in currentState &&
					!(known && 'Slide' in known && known.index === currentState.index)
				) {
					currentState = withOwnAnswer(code, currentState, kept, Date.now());
				}
			}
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
		document.addEventListener('visibilitychange', hide);
		const stop = onReturn(() => {
			const glance = hiddenAt !== undefined && Date.now() - hiddenAt < AWAY_MS;
			hiddenAt = undefined;
			if (glance || over || reconnecting || currentState === undefined) return;
			disconnect();
			doubtAnswer();
			connectServer(gameCode, 1);
		});
		return () => {
			document.removeEventListener('visibilitychange', hide);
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

	function requestName(name: string) {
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

		sendEvent(JSON.stringify({ Player: { IndexAnswer: index } }));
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

		sendEvent(JSON.stringify({ Player: { IndexArrayAnswer: uniqueIndices } }));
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

		sendEvent(JSON.stringify({ Player: { StringAnswer: text } }));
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

		sendEvent(JSON.stringify({ Player: { StringArrayAnswer: texts } }));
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

		sendEvent(JSON.stringify({ Player: { NumberAnswer: value } }));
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

		sendEvent(JSON.stringify({ Player: { PointAnswer: point } }));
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

		sendEvent(JSON.stringify({ Player: { IndexAnswer: index } }));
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

		sendEvent(JSON.stringify({ Player: { StringArrayAnswer: entries } }));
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

		sendEvent(JSON.stringify({ Player: { StringArrayAnswer: ideas } }));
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

		sendEvent(JSON.stringify({ Player: { IndexArrayAnswer: indices } }));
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
{#if currentState === undefined}
	<Loading />
{:else if 'Error' in currentState}
	<!-- Whatever went wrong, the way back is a code: another one, or this one again. -->
	<Join {code} problem={currentState.Error} />
{:else if 'Game' in currentState}
	{@const game = currentState.Game}
	{#if 'NameChoose' in game}
		{@const { sending, error: errorMessage } = game.NameChoose}
		<ChooseName setName={requestName} {sending} {errorMessage} />
	{:else if 'WaitingScreen' in game}
		<WaitingMobile {name} />
	{:else if 'Summary' in game}
		{@const { score, points, config } = game.Summary}
		{#snippet summary()}
			<Summary {score} recap={recapEntries} {points} {config} />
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
	{@const { Slide: slide, index, count, score } = currentState}
	{#if 'MultipleChoice' in slide}
		{@const { MultipleChoice: kind, question, answers, media, results, answered, answer_mode } = slide}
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
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
				{#if answer_mode === 'MultipleAnswers'}
					<MultipleAnswersResult
						{name}
						{score}
						questionText={question || ''}
						answers={answers || []}
						results={results || []}
						{answered}
					/>
				{:else}
					<Result
						{name}
						{score}
						questionText={question || ''}
						answered={answered !== undefined}
						correct={isMcqAnswerCorrect(answered, results, answer_mode)}
					>
						{#if typeof answered === 'number'}{answers?.[answered]?.Text}{/if}
						{#snippet correctAnswer()}
							{#each answers ?? [] as answer, i (i)}
								{#if results?.[i]?.correct}
									<div>{answer?.Text}</div>
								{/if}
							{/each}
						{/snippet}
					</Result>
				{/if}
		{/if}
	{:else if 'Score' in slide}
		{@const { points, position, behind, next, tied } = slide.Score}
		{@const final = index + 1 === count}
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
		{@const {
			TypeAnswer: kind,
			question,
			answers,
			media,
			answered,
			accept_answers,
			case_sensitive
		} = slide}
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
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Result
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				correct={answered === undefined
					? false
					: (answers
							?.map((a) => a.trim())
							.map((a) => (case_sensitive ? a : a.toLowerCase()))
							.includes(case_sensitive ? answered.trim() : answered.trim().toLowerCase()) ?? false)}
			>
				{answered}
				{#snippet correctAnswer()}
					{#each answers ?? [] as answer, i (i)}
						<div>{answer}</div>
					{/each}
				{/snippet}
			</Result>
		{/if}
	{:else if 'Order' in slide}
		{@const { Order: kind, question, answers, media, answered, axis_labels } = slide}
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
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Result
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				correct={answered === undefined || answers === undefined
					? false
					: answers.length === answered.length && zip(answers, answered).every(([a, b]) => a === b)}
			>
				<ol>
					{#each answered ?? [] as item, i (i)}
						<li>{item}</li>
					{/each}
				</ol>
				{#snippet correctAnswer()}
					<ol>
						{#each answers ?? [] as item, i (i)}
							<li>{item}</li>
						{/each}
					</ol>
				{/snippet}
			</Result>
		{/if}
	{:else if 'Slider' in slide}
		{@const { Slider: kind, question, media, range, unit, answered, correct, tolerance } = slide}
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
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Result
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				correct={answered !== undefined &&
					correct !== undefined &&
					Math.abs(answered - correct) <= (tolerance ?? 0) + (range?.step ?? 1) * 1e-6}
			>
				{#if answered !== undefined}
					{formatSliderValue(answered, range ?? { min: 0, max: 100, step: 1 }, unit)}
				{/if}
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
		{@const { Scale: kind, question, media, points, labels, style, answered } = slide}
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
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				answer={answered?.toString()}
			/>
		{/if}
	{:else if 'Poll' in slide}
		{@const { Poll: kind, question, media, answers, answered } = slide}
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
					answers={(answers ?? []).map((answer) => answer.Text)}
				/>
			{:else}
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				answer={answered === undefined ? undefined : answers?.[answered]?.Text}
			/>
		{/if}
	{:else if 'Pin' in slide}
		{@const { Pin: kind, question, media, answered, scored, correct_area } = slide}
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
				<WaitingOthers {name} {score} />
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
					questionText={question || ''}
					answered={answered !== undefined}
					correct={isPinOnTarget(answered, correct_area)}
					correctAnswer={answered === undefined ? pinTarget : undefined}
				>
					<div class="pin-answer">
						<PinBoard
							{media}
							myPin={answered}
							shape={correct_area}
							showShape={!isPinOnTarget(answered, correct_area)}
							hug
						/>
					</div>
				</Result>
			{:else}
				{#snippet droppedPin()}
					<div class="pin-answer">
						<PinBoard {media} myPin={answered} hug />
					</div>
				{/snippet}
				<Recorded
					{name}
					{score}
					questionText={question || ''}
					answered={answered !== undefined}
					answer={droppedPin}
				/>
			{/if}
		{/if}
	{:else if 'FreeText' in slide}
		{@const { FreeText: kind, question, media, mode, answered } = slide}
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
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				answer={answered?.map(isolate).join(' · ')}
			/>
		{/if}
	{:else if 'Brainstorm' in slide}
		{@const { Brainstorm: kind, question, media, ideas, answered, contributed } = slide}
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
				<WaitingOthers {name} {score} />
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
				<WaitingOthers {name} {score} />
			{/if}
		{:else if kind === 'AnswersResults'}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={contributed !== undefined || answered !== undefined}
				answer={(contributed ?? answered?.map((picked) => ideas?.[picked] ?? ''))
					?.map(isolate)
					.join(' · ')}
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
