<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { resolve } from '$app/paths';
	import { carryOver } from '$lib/animation/carryOver.svelte';
	import { MAX_TEAM_SIZE } from '$lib/client/generated/limits';
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import Loading from '$lib/feedback/Loading.svelte';
	import MissingQuiz from '$lib/feedback/MissingQuiz.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import { checkGame } from '$lib/game/connection';
	import { lastGameOptions, openGame, rememberGameOptions } from '$lib/gameOptions';
	import HelpTip from '$lib/help/HelpTip.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime.js';
	import { lintProblemMessages, onlyProblemSlide } from '$lib/question-types/common/lintMessages';
	import { getFuizOrigin } from '$lib/quiz/fuizOrigin';
	import { addIds } from '$lib/quiz/ids';
	import { playIdlessConfig, type StartProgress } from '$lib/quiz/startGame';
	import type { CreationId, ExportedFuiz } from '$lib/storage';
	import SymbolSetSelect from '$lib/symbols/SymbolSetSelect.svelte';
	import {
		type GenericIdlessFuizConfig,
		type GenericIdlessSlide,
		getQuestionType,
		type NameStyle,
		type QuestionType
	} from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import Stepper from '$lib/ui/Stepper.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import WavyCircular from '$lib/ui/WavyCircular.svelte';
	import PersonAddOutline from '~icons/ui/add-person';
	import Die from '~icons/ui/die';
	import TheaterComedyOutline from '~icons/ui/masks';
	import NotAllowedText from '~icons/ui/not-allowed-text';
	import GroupsOutline from '~icons/ui/people';
	import PhoneAndroidOutline from '~icons/ui/phone';
	import LeaderboardOutline from '~icons/ui/podium';
	import ShortText from '~icons/ui/short-text';
	import Shuffle from '~icons/ui/shuffle';
	import TimerOutline from '~icons/ui/stopwatch';
	import StopwatchEndless from '~icons/ui/stopwatch-endless';
	import StopwatchPlay from '~icons/ui/stopwatch-play';
	import TradingTiles from '~icons/ui/trading-tiles';

	type Quiz = ExportedFuiz | 'blocked' | undefined;

	let { id, quiz }: { id: CreationId; quiz: Quiz | Promise<Quiz> } = $props();

	// Tracked separately from the {#await} so the head can stay at the top level.
	const titleOf = (quiz: Quiz) => (quiz && quiz !== 'blocked' ? quiz.config.title : '');
	let quizTitle = $state(untrack(() => (quiz instanceof Promise ? '' : titleOf(quiz))));
	$effect(() => {
		Promise.resolve(quiz).then((read) => {
			quizTitle = titleOf(read);
		});
	});

	let loading = $state(false);
	let progress = $state<StartProgress | undefined>(undefined);

	let errorMessage = $state('');

	// Leaving while the pictures upload is a change of mind: the game shouldn't still open.
	const left = new AbortController();
	onDestroy(() => left.abort());

	/**
	 * The game of this quiz that is still on, if the host came back here from it. Starting
	 * again would leave its players waiting in a game no one runs.
	 */
	async function findOpenGame(uniqueId: string): Promise<string | undefined> {
		const code = openGame.get();
		if (code === undefined || getFuizOrigin(code)?.uniqueId !== uniqueId) return undefined;
		return (await checkGame(code)) === 'on' ? code : undefined;
	}

	const options = $state(lastGameOptions());

	// Kept as they change, not only on starting: a quiz with a problem sends the host off to
	// the editor first.
	$effect(() => rememberGameOptions(options));

	// A switch that brings up more settings moves the rest of the page.
	let form = $state<HTMLFormElement>();
	carryOver(
		() => `${options.nameStyle !== null} ${options.teams}`,
		() => 'options',
		() => form
	);

	const arriving = $derived({
		y: '0.5em',
		duration: prefersReducedMotion.current ? 0 : 220,
		easing: cubicOut
	});

	/** The kind of random names to go back to when they're switched off and on again. */
	let lastNameStyle: NameStyle = { Petname: 2 };

	type StyleKey = 'Pet' | 'Roman';
	const styleKinds: StyleKey[] = ['Pet', 'Roman'];

	function styleLabel(k: StyleKey): string {
		return k === 'Pet' ? m.petnames() : m.romannames();
	}

	function exampleFor(k: StyleKey, len: 2 | 3): string {
		if (k === 'Pet') return len === 2 ? 'Swift Fox' : 'Quietly Swift Fox';
		return len === 2 ? 'Marcus Aurelius' : 'Marcus Aurelius Cato';
	}

	// https://stackoverflow.com/a/2450976
	function shuffleArray<T>(original: T[]): T[] {
		// A copy: a start that fails can be tried again without shuffling
		const array = [...original];
		let currentIndex = array.length;

		// While there remain elements to shuffle.
		while (currentIndex > 0) {
			// Pick a remaining element.
			const randomIndex = Math.floor(Math.random() * currentIndex);
			currentIndex--;

			// And swap it with the current element.
			[array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
		}

		return array;
	}

	function conditionalShuffleAnswer<T>(
		slide: GenericIdlessSlide<T>,
		shuffleAnswers: boolean
	): GenericIdlessSlide<T> {
		if (!shuffleAnswers) return slide;
		// Only slides whose options are interchangeable get shuffled. A puzzle's
		// order *is* its answer (the server shuffles what players see), and a
		// type-answer's list is a set of accepted spellings, not choices.
		return {
			...slide,
			...('MultipleChoice' in slide && {
				MultipleChoice: {
					...slide.MultipleChoice,
					answers: shuffleArray(slide.MultipleChoice.answers)
				}
			}),
			...('Poll' in slide && {
				Poll: { ...slide.Poll, answers: shuffleArray(slide.Poll.answers) }
			})
		};
	}

	function shuffle<T>(
		config: GenericIdlessFuizConfig<T>,
		shuffleSlides: boolean,
		shuffleAnswers: boolean
	): GenericIdlessFuizConfig<T> {
		return {
			...config,
			slides: (shuffleSlides ? shuffleArray(config.slides) : config.slides).map((slide) =>
				conditionalShuffleAnswer(slide, shuffleAnswers)
			)
		};
	}

	/**
	 * Every field across all slide types that closes an answering window (or, for
	 * an info slide, moves the game on by itself). Nulling them is what "host
	 * paced" means; `introduce_question` is left alone so the question still
	 * reveals its answers on cue.
	 */
	const PACED_FIELDS = ['time_limit', 'idea_time_limit', 'vote_time_limit', 'duration'] as const;

	// Host-paced: drop every answering time limit so the host advances manually.
	function hostPace<T>(
		config: GenericIdlessFuizConfig<T>,
		hostPaced: boolean
	): GenericIdlessFuizConfig<T> {
		if (!hostPaced) return config;
		return {
			...config,
			slides: config.slides.map((slide) => {
				const kind = getQuestionType(slide);
				const body: Record<string, unknown> = {
					...(slide as unknown as Record<QuestionType, Record<string, unknown>>)[kind]
				};
				for (const field of PACED_FIELDS) {
					if (field in body) body[field] = null;
				}
				return { [kind]: body } as GenericIdlessSlide<T>;
			})
		};
	}
</script>

<PageHead title={quizTitle || m.options()} />

{#await quiz}
	<Loading />
{:then fuiz}
	{#if fuiz === 'blocked'}
		<StorageBlocked />
	{:else if !fuiz}
		<MissingQuiz />
	{:else}
		{const { config, uniqueId, versionId } = $derived(fuiz)}
		{const lintMessage = $derived(lintProblemMessages(addIds(config)))}
		{const fixSlide = $derived(onlyProblemSlide(addIds(config)))}
		<TypicalPage centered>
			<form
				bind:this={form}
				onsubmit={(e) => {
					e.preventDefault();
					if (lintMessage) return;
					errorMessage = '';
					loading = true;
					progress = undefined;
					// As they are now, whatever is switched while the pictures upload
					const chosen = $state.snapshot(options);
					playIdlessConfig(
						config,
						{
							random_names: chosen.nameStyle,
							show_answers: chosen.questionsOnPlayersDevices || chosen.teams,
							no_leaderboard: !chosen.leaderboard,
							ignore_speed: !chosen.speedCounts,
							profanity: chosen.censorNames ? 'Censor' : 'Allow',
							...(chosen.teams && { teams: { size: chosen.teamSize, assign_random: chosen.assignRandom } }),
							// The server picks the delays; the host can switch it during the game.
							auto_advance: { enabled: chosen.autoAdvance },
							presentation: { symbols: chosen.symbols }
						},
						{ uniqueId, versionId },
						(p) => (progress = p),
						(ready) => hostPace(
								shuffle(ready, chosen.shuffleSlides, chosen.shuffleAnswers),
								chosen.hostPaced
							),
						left.signal
					).then((err) => {
						loading = false;
						progress = undefined;
						if (err) {
							errorMessage = err;
						}
					});
				}}
			>
				<h1>{m.options()}</h1>
				{#if config.title}<p class="quiz" data-transition="title"><bdi>{config.title}</bdi></p>{/if}

				<div class="section">
					<SectionLabel as="h2" --section-label-padding="0 0.3em">{m.section_players()}</SectionLabel>
					<Card gap="0.6em" padding="0.6em 0.7em">
						<Switch
							id="random"
							checked={options.nameStyle !== null}
							onchange={(checked) => {
								if (options.nameStyle !== null) lastNameStyle = options.nameStyle;
								options.nameStyle = checked ? lastNameStyle : null;
							}}
						>
							<TheaterComedyOutline height="1.2em" width="1.2em" />
							{m.randomized_names()}
						</Switch>
						{#if options.nameStyle !== null}
							{const len = $derived('Roman' in options.nameStyle ? options.nameStyle.Roman : options.nameStyle.Petname)}
							{const currentKind: StyleKey = $derived('Roman' in options.nameStyle ? 'Roman' : 'Pet')}
							<div class="more" in:fly={arriving}>
							<div class="style-grid">
								{#each styleKinds as k (k)}
									<Card
										level="high"
										padding="0.6em 0.7em"
										selected={currentKind === k}
										onclick={() =>
											(options.nameStyle = k === 'Roman' ? { Roman: len } : { Petname: len })}
									>
										<div class="style-title">{styleLabel(k)}</div>
										<div class="style-hint">{exampleFor(k, len)}</div>
									</Card>
								{/each}
							</div>
							<Stepper
								value={len}
								onchange={(v) => {
									if (options.nameStyle !== null && (v === 2 || v === 3))
										options.nameStyle = 'Roman' in options.nameStyle ? { Roman: v } : { Petname: v };
								}}
								min={2}
								max={3}
							>
								<ShortText height="1.2em" width="1.2em" />
								{m.random_name_length()}
							</Stepper>
							</div>
						{:else}
						<!-- Random names are never rude -->
						<div in:fly={arriving}>
						<Switch id="censor" bind:checked={options.censorNames}>
							<NotAllowedText height="1.2em" width="1.2em" />
							{m.censor_names()}
						</Switch>
						</div>
						{/if}
					</Card>
				</div>

				<div class="section" data-keep-by="top" data-keep="teams">
					<SectionLabel as="h2" --section-label-padding="0 0.3em">{m.section_teams()}</SectionLabel>
					<Card gap="0.6em" padding="0.6em 0.7em">
						<Switch id="teams" bind:checked={options.teams}>
							<GroupsOutline height="1.2em" width="1.2em" />
							{m.teams()}
							{#snippet help()}
								<HelpTip id="teams" about={m.teams()} to="/help/teams" link={m.how_teams_work()}
									>{m.help_teams()}</HelpTip
								>
							{/snippet}
						</Switch>
						{#if options.teams}
							<div class="more" in:fly={arriving}>
							<Stepper bind:value={options.teamSize} min={2} max={MAX_TEAM_SIZE}>
								<PersonAddOutline height="1.2em" width="1.2em" />
								{m.optimal_team_size()}
							</Stepper>
							<Switch id="assign_random" bind:checked={options.assignRandom}>
								<Die height="1.2em" width="1.2em" />
								{m.assign_random()}
							</Switch>
							</div>
						{/if}
					</Card>
				</div>

				<div class="section" data-keep-by="top" data-keep="display">
					<SectionLabel as="h2" --section-label-padding="0 0.3em">{m.section_display()}</SectionLabel>
					<Card gap="0.6em" padding="0.6em 0.7em">
						<Switch
							id="players"
							bind:checked={options.questionsOnPlayersDevices}
							stuck={options.teams ? true : undefined}
						>
							<PhoneAndroidOutline height="1.2em" width="1.2em" />
							{m.questions_on_players_devices()}
							{#snippet help()}
								<HelpTip id="devices" about={m.questions_on_players_devices()}
									>{m.help_questions_on_devices()}</HelpTip
								>
							{/snippet}
						</Switch>
						{#if options.teams}<p class="why" in:fly={arriving}>{m.always_on_with_teams()}</p>{/if}
						<Switch id="leaderboard" bind:checked={options.leaderboard}>
							<LeaderboardOutline height="1.2em" width="1.2em" />
							{m.leaderboard()}
						</Switch>
						<!-- Without a time limit there is no fast or slow -->
						<Switch id="speed" bind:checked={options.speedCounts} stuck={options.hostPaced ? false : undefined}>
							<TimerOutline height="1.2em" width="1.2em" />
							{m.speed_counts()}
						</Switch>
						<Switch id="unlimited_time" bind:checked={options.hostPaced}>
							<StopwatchEndless height="1.2em" width="1.2em" />
							{m.unlimited_time()}
						</Switch>
						<Switch id="auto_advance" bind:checked={options.autoAdvance}>
							<StopwatchPlay height="1.2em" width="1.2em" />
							{m.auto_advance()}
							{#snippet help()}
								<HelpTip id="auto-advance" about={m.auto_advance()}>{m.help_auto_advance()}</HelpTip>
							{/snippet}
						</Switch>
						<SymbolSetSelect id="symbols" bind:value={options.symbols} />
					</Card>
				</div>

				<div class="section" data-keep-by="top" data-keep="randomization">
					<SectionLabel as="h2" --section-label-padding="0 0.3em">{m.section_randomization()}</SectionLabel>
					<Card gap="0.6em" padding="0.6em 0.7em">
						<Switch id="shuffle_slides" bind:checked={options.shuffleSlides}>
							<Shuffle height="1.2em" width="1.2em" />
							{m.shuffle_slides()}
						</Switch>
						<Switch id="shuffle_answers" bind:checked={options.shuffleAnswers}>
							<TradingTiles height="1.2em" width="1.2em" />
							{m.shuffle_answers()}
						</Switch>
					</Card>
				</div>

				<ErrorMessage
					errorMessage={lintMessage ?? errorMessage}
					fix={lintMessage && fixSlide !== undefined
						? {
								label: m.go_to_slide(),
								href: `${resolve(localizeHref(`/quiz/${id}/edit`))}?slide=${fixSlide + 1}`
							}
						: undefined}
				/>
				<div class="start-row" data-keep="start">
					<FancyButton type="submit" disabled={loading || lintMessage !== undefined}>
						<span id="button">
							{#if loading}
								{const uploading = $derived(progress?.phase === 'uploading' ? progress : undefined)}
								{const label = $derived(uploading
									? m.uploading_images({ done: uploading.done, total: uploading.total })
									: progress
										? m.creating_game()
										: m.start())}
								<!-- Counting images and making the game are separate indicators,
								     so the switch between them starts the second one fresh. -->
								{#key uploading !== undefined}
									<WavyCircular
										value={uploading ? uploading.done / uploading.total : undefined}
										size={26}
										thick
										{label}
									/>
								{/key}
								<span aria-live="polite">{label}</span>
							{:else}
								{m.start()}
							{/if}
						</span>
					</FancyButton>
				</div>
				{#await findOpenGame(uniqueId) then code}
					{#if code !== undefined}
						<div class="start-row">
							<FancyAnchorButton palette="tertiary" href={resolve(localizeHref(`/host/${code}`))}>
								<span class="back">{m.back_to_game()} <bdi>{code}</bdi></span>
							</FancyAnchorButton>
						</div>
					{/if}
				{/await}
			</form>
		</TypicalPage>
	{/if}
{/await}

<style>
	form {
		display: flex;
		flex-direction: column;
		max-width: min(36ch, 90vw);
		gap: 1em;
		padding: 0.5em;
		box-sizing: border-box;
		margin: 0 auto;
	}

	.more {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	/* Under the words of the setting it is about, which is faded while this is not. */
	.why {
		margin: -0.6em 0 0;
		padding-inline-start: 2.125em;
		font-size: 0.8em;
		color: var(--on-surface-variant);
	}

	/* The narrowest phones need the page's edges for the settings. */
	@media (width <= 360px) {
		form {
			max-width: none;
			padding-inline: 0.4em;
		}
	}

	.quiz {
		margin: -0.8em 0 0;
		text-align: center;
		overflow-wrap: anywhere;
		opacity: 0.75;
	}

	h1 {
		margin: 0;
		font-size: 1.5em;
		text-align: center;
	}

	.section {
		display: flex;
		flex-direction: column;
		gap: 0.2em;
	}

	.start-row {
		display: flex;
		justify-content: center;
	}

	#button {
		/* The indicator in the button's own white, on the disabled grey. */
		--wavy-active: currentColor;
		--wavy-track: color-mix(in srgb, currentColor 30%, transparent);
		padding: 0.1em 0.5em;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5em;
		min-height: 1.3em;
		font-family: var(--alternative-font);
		font-variant-numeric: tabular-nums;
	}

	.back {
		display: block;
		padding: 0.1em 0.5em;
		text-align: center;
		font-family: var(--alternative-font);
	}

	.style-grid {
		display: grid;
		/* One above the other where a long name wouldn't fit beside another. */
		grid-template-columns: repeat(auto-fit, minmax(min(7.5em, 100%), 1fr));
		gap: 0.5em;
	}

	.style-title {
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 1em;
		overflow-wrap: anywhere;
	}

	.style-hint {
		font-size: 0.75em;
		color: var(--on-surface-variant);
		font-style: italic;
		margin-top: 0.15em;
	}
</style>
