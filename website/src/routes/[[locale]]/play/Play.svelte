<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import {
		type Answer,
		type Condition,
		Past,
		PlayerSession,
		type PlayerUpdate,
		type Presentation,
		Role
	} from '$lib/client';
	import Loading from '$lib/feedback/Loading.svelte';
	import Reconnecting from '$lib/feedback/Reconnecting.svelte';
	import { type RecapEntry, setRecap } from '$lib/feedback/recap/context';
	import Announcer from '$lib/game/Announcer.svelte';
	import { keepAwake } from '$lib/game/keepAwake';
	import { connect, idKey, type LiveConnection, outdatedProblem } from '$lib/game/liveConnection';
	import * as m from '$lib/paraglide/messages.js';
	import { recapFrom, type Screen, screenFrom } from '$lib/play/fromClient';
	import { hasPodium, podiumWaits } from '$lib/play/podiumWait';
	import { loadScreens, type Screens } from '$lib/play/screens';
	import { setPresentation } from '$lib/presentation.svelte';
	import { setPlayerGame } from '$lib/question-types/common/player/game';
	import { addIds } from '$lib/quiz/ids';
	import { remembered } from '$lib/remembered';
	import Formatted from '$lib/text/Formatted.svelte';
	import ChooseName from './ChooseName.svelte';
	import Join from './Join.svelte';
	import { forgetSummary, readSummary, writeSummary } from './keptSummary';
	import { readOwnAnswer, writeOwnAnswer } from './ownAnswer';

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

	/** Puts something on screen that the game isn't at. */
	function showInstead(next: Screen | undefined) {
		shown = next;
		screen = next?.kind ?? '';
		owesAnswer = false;
		hasAnswered = false;
	}

	/** For when there is no game to show. */
	function showProblem(problem: string) {
		session?.give_up();
		showInstead({ kind: 'Error', problem });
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

	let presentation = $state.raw<Presentation>();
	setPresentation(() => presentation);

	let showAnswers = $state(false);

	let name = $derived((leaderboardName ? leaderboardName + ' - ' : '') + (setName ?? m.you()));

	let connection: LiveConnection | undefined;

	/** Whether the summary has to wait for the podium on the host's screen. */
	let podiumFirst = $state(false);

	let reconnecting = $state(false);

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
		const kept = readSummary(code);
		if (kept) {
			podiumFirst = false;
			recapEntries = kept.recap;
			setName = kept.name;
			leaderboardName = kept.team ?? '';
			session?.give_up();
			showInstead(kept.summary);
		} else {
			showProblem(problem);
		}
	}

	/** Forgets the last game, for a player going from one straight to another. */
	function startAfresh() {
		session = undefined;
		setName = undefined;
		showInstead(undefined);
		leaderboardName = '';
		teammates = [];
		recapEntries = [];
		presentation = undefined;
		showAnswers = false;
		podiumFirst = false;
		reconnecting = false;
	}

	/** Shows how things are with the connection, or the game again once it is back. */
	function showCondition(condition: Condition) {
		reconnecting = condition === 'Reconnecting';
		if (condition === 'Fine' || condition === 'Reconnecting') return;
		// Joining again takes the game back from the other tab.
		if (condition === 'Elsewhere') showProblem(m.open_elsewhere());
		else if (condition === 'Locked') showProblem(m.game_locked());
		else if ('Outdated' in condition) showProblem(outdatedProblem(condition.Outdated.side));
		else if ('Unreachable' in condition) {
			showProblem(condition.Unreachable.joined ? m.connection_lost_join() : m.cannot_connect());
		} else showOver(condition.Over.known ? m.game_ended() : m.code_not_exist());
	}

	function pastOf(code: string): Past {
		if (readSummary(code)) return Past.Finished;
		return remembered.get(idKey(code, Role.Player)) === undefined ? Past.New : Past.Returning;
	}

	function receive(text: string) {
		session ??= new PlayerSession(code, readOwnAnswer());
		apply(session.receive(text, Date.now()));
	}

	/** Does what came of a message, a name or an answer. What is `null` has not changed. */
	function apply(update: PlayerUpdate) {
		if (update.remember !== null) remembered.set(idKey(code, Role.Player), update.remember);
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
		if (update.keep_answer !== null) writeOwnAnswer(update.keep_answer);
		else if (update.forget_answer) writeOwnAnswer(null);
		if (update.view !== null) shown = screenFrom(update.view);
		if (update.screen !== null) screen = update.screen;
		if (update.owes_answer !== null) owesAnswer = update.owes_answer;
		if (update.has_answered !== null) hasAnswered = update.has_answered;
		if (update.send !== null) connection?.send(update.send);
		for (const what of update.tell) connection?.tell(what);
	}

	$effect(() => {
		const gameCode = code;
		return untrack(() => {
			startAfresh();
			connection = connect({
				code: gameCode,
				role: Role.Player,
				past: pastOf(gameCode),
				receive,
				show: showCondition,
				failed: showProblem,
				opening: () => session?.reconnect(),
				doubtAnswer: () => session?.doubt_answer(Date.now())
			});
			return connection.stop;
		});
	});

	// Once the game is over there is nothing to stay awake for.
	let over = $derived(shown?.kind === 'Error' || shown?.kind === 'Summary');
	$effect(() => {
		if (!over) return keepAwake();
	});

	function requestName(name: string) {
		if (session) apply(session.choose_name(name));
	}

	function answer(value: Answer) {
		if (session) apply(session.answer(value, Date.now()));
	}

	function searchTeammate(query: string) {
		if (session) apply(session.search_teammate(query));
	}

	function deselectTeammate(name: string) {
		if (session) apply(session.deselect_teammate(name));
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
	{const { AwaitPodium, ChooseTeammates, FindTeam, Leaderboard, SlideScreens, Summary, WaitingMobile } = $derived(screens)}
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
			onsearch={searchTeammate}
			ondeselect={deselectTeammate}
		/>
	{:else if shown.kind === 'Slide'}
		<SlideScreens slide={shown.slide} score={shown.score} {name} {showAnswers} onanswer={answer} />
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
