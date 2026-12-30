<script lang="ts">
	import { scale } from 'svelte/transition';
	import { isStill } from '$lib/animation/settle';
	import EmptyAnswerButton from '$lib/game/EmptyAnswerButton.svelte';
	import TextAnswerButton from '$lib/game/TextAnswerButton.svelte';
	import { limits } from '$lib/limits';
	import { formatNumber } from '$lib/numbers';
	import { paletteClass } from '$lib/palette';
	import * as m from '$lib/paraglide/messages.js';
	import { symbolSets } from '$lib/symbols';
	import { fitMetrics } from '$lib/ui/FitText.svelte';
	import { type FirstQuestion, isExample, withTitle } from './firstQuestion';
	import PhoneFrame from './PhoneFrame.svelte';
	import WrittenField from './WrittenField.svelte';

	/** The big screen with a question to write on it, and a phone to answer it on. */
	let {
		question = $bindable(),
		example
	}: {
		question: FirstQuestion;
		example: FirstQuestion;
	} = $props();

	const symbols = symbolSets.garden.symbols;

	let written = $derived(
		question.answers.map((text, index) => ({ text, index })).filter(({ text }) => text.trim())
	);
	let fit = $derived(fitMetrics(written.map(({ text }) => text)));
	let untouched = $derived(isExample(question, example));

	let picked = $state<number>();
	/** Not once there is nothing left of it to pick */
	let chosen = $derived(written.find(({ index }) => index === picked)?.index);

	function answer(index: number, text: string) {
		question = { ...question, answers: question.answers.with(index, text) };
	}
</script>

<div class="maker">
	<div class="screen" data-writing>
		<div class="question">
			<span class="line">
				<WrittenField
					value={question.title}
					example={example.title}
					label={m.question_text()}
					placeholder={m.question_text()}
					roomFor={36}
					maxLength={limits.fuiz.multipleChoice.maxTitleLength}
					oninput={(title) => (question = withTitle(question, title, example))}
				/>
			</span>
		</div>
		<div class="answers">
			{#each question.answers as text, index (index)}
				{const symbol = $derived(symbols[index])}
				<!-- Its field takes the focus from anywhere on it -->
				<label class={['answer', paletteClass(index), { empty: !text }]}>
					<symbol.icon height="1.5em" width="1.5em" aria-hidden="true" />
					<span class="text">
						<WrittenField
							value={text}
							example={example.answers[index]}
							label={`${m.answer_text()} ${index + 1}`}
							placeholder={m.add_answer()}
							roomFor={24}
							maxLength={limits.fuiz.maxAnswerTextLength}
							caret={untouched && !text}
							oninput={(value) => answer(index, value)}
						/>
					</span>
					{#if chosen === index}
						<span
							class="count"
							aria-hidden="true"
							in:scale={{ start: 0.5, duration: isStill() ? 0 : 220 }}>{formatNumber(1)}</span
						>
					{/if}
				</label>
			{/each}
		</div>
	</div>
	<div class="phone">
		<PhoneFrame question={question.title}>
			<div class={['tiles', { symbols: written.length === 0 }]}>
				{#each written as { text, index } (index)}
					<div
						class={['tile', { passed: chosen !== undefined && chosen !== index }]}
						in:scale={{ start: 0.9, duration: isStill() ? 0 : 220 }}
					>
						<TextAnswerButton
							{index}
							answerText={text}
							correct={undefined}
							{fit}
							pressed={chosen === index}
							onclick={() => (picked = chosen === index ? undefined : index)}
						/>
					</div>
				{:else}
					{#each question.answers.keys() as index (index)}
						<EmptyAnswerButton {index} />
					{/each}
				{/each}
			</div>
		</PhoneFrame>
	</div>
</div>

<style>
	/* The phone stands on the corner of the screen, half of it over the edge. */
	.maker {
		--phone-width: calc(var(--phone-height) / 2);
		position: relative;
		display: grid;
		padding-inline-end: calc(var(--phone-width) / 2);
	}

	.phone {
		position: absolute;
		inset-block-end: -1.8rem;
		inset-inline-end: 0;
		width: var(--phone-width);
		height: min(var(--phone-height), 100% - 1.2rem);
		font-size: calc(var(--phone-height) / 26);
	}

	.screen {
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		min-width: 0;
		padding: 0.9em;
		padding-inline-end: calc(var(--phone-width) / 2 + 0.9em);
		border: 1px solid var(--outline);
		border-radius: 1rem;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	.question {
		flex: 1;
		display: grid;
		place-items: center;
		padding: 0.4em 0.2em;
		font-family: var(--alternative-font);
		font-weight: 800;
		font-size: 3.1em;
		line-height: 1.15;
		letter-spacing: -0.02em;
		text-align: center;
	}

	/* Drawn under the whole question, however many lines it has. */
	.line {
		max-width: 100%;
		padding-bottom: 0.08em;
		border-bottom: 2px solid var(--outline);
		transition: border-color var(--quick) var(--ease-out);
	}

	.line:hover {
		border-color: color-mix(in srgb, var(--on-surface) 50%, transparent);
	}

	.line:focus-within {
		border-color: var(--on-surface);
	}

	.answers {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.7em;
	}

	.answer {
		display: flex;
		align-items: center;
		gap: 0.6em;
		box-sizing: border-box;
		min-height: clamp(2.6em, 9.5svh, 4em);
		padding: 0.3em 0.7em;
		border: 0.08em solid transparent;
		border-radius: 0.5em;
		background: var(--btn-bg);
		box-shadow: 0 0.2em 0 var(--btn-deep);
		color: var(--btn-fg, #fff);
		font-size: 1.5em;
		font-weight: 600;
		line-height: 1.2;
		cursor: text;
		transition:
			background-color var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	.answer > :global(svg) {
		flex: none;
	}

	/* Still to be written: only the outline of an answer. */
	.answer.empty {
		border-color: var(--btn-ink);
		background: transparent;
		box-shadow: 0 0.15em 0 var(--btn-ink);
		color: var(--on-surface);
	}

	.answer.empty > :global(svg) {
		color: var(--btn-ink);
	}

	.answer:focus-within {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	/* How many picked it, as the big screen says once everyone has. */
	.count {
		flex: none;
		display: grid;
		place-items: center;
		width: 1.5em;
		height: 1.5em;
		border-radius: 50%;
		background: #fff;
		color: var(--btn-deep);
		font-weight: 700;
		line-height: 1;
	}

	.tiles {
		--fit-max: 1.5em;
		display: grid;
		grid-auto-rows: minmax(0, 1fr);
		gap: 0.15em;
		height: 100%;
	}

	/* Where there is no height for it above the name, as much on the other side of it. */
	.tile :global(.row > .icon) {
		font-size: 1.3em;
	}

	.tile :global(.row > .text) {
		padding-inline-end: 1.82em;
	}

	/* The symbol above the name, as on the phones of a team: these are narrow. */
	@container tile (height >= 5.5rem) {
		.tile :global(.row) {
			display: grid;
			grid-template-rows: minmax(0, 1.15fr) minmax(0, 1fr);
		}

		.tile :global(.row > .icon) {
			place-self: end center;
			padding: 0 0 0.1em;
			font-size: 2em;
		}

		.tile :global(.row > .text) {
			width: 100%;
			padding: 0;
		}

		.tile :global(.box > .text) {
			margin-block: 0.1em auto;
		}
	}

	.tile {
		container: tile / size;
		min-height: 0;
		transition: opacity var(--quick) var(--ease-out);
	}

	.tile.passed {
		opacity: 0.45;
	}

	.tile > :global(*) {
		height: 100%;
	}

	.tiles.symbols {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	@media (width <= 43.75rem) {
		.maker {
			padding: 0;
		}

		/* The visitor is holding one. */
		.phone {
			display: none;
		}

		.screen {
			padding: 0.6em;
		}

		.question {
			min-height: 3.4em;
			font-size: 1.7em;
		}

		.answers {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.55em;
		}

		.answer {
			min-height: 2.6em;
			font-size: 1.25em;
		}
	}
</style>
