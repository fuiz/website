<script lang="ts">
	import PinBoard from '$lib/game/PinBoard.svelte';
	import TextBar from '$lib/game/TextBar.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { keepDraft } from '$lib/question-types/player/draft';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import { readyToType } from '$lib/question-types/player/readyToType';
	import type { Media, PinPoint } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let {
		questionText,
		name,
		score,
		media,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		media: Media | undefined;
		onanswer: (point: PinPoint) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('Pin', questionText);
	const kept = draft.read() as PinPoint | undefined;
	let pin = $state<PinPoint | undefined>(typeof kept?.x === 'number' ? kept : undefined);
	$effect(() => draft.write(pin));

	/** Where the pin is, for whoever moves it with the arrow keys without seeing it. */
	let position = $derived(
		pin && m.pin_position({ x: Math.round(pin.x * 100), y: Math.round(pin.y * 100) })
	);
</script>

<PlayerLayout {name} {score}>
	<div class="stack" {@attach readyToType}>
		<div class="question"><TextBar text={questionText} fit /></div>
		<div class="board">
			<div class="fill">
				<PinBoard {media} myPin={pin} interactive onpick={(point) => (pin = point)} />
			</div>
		</div>
		<div class="actions">
			<div class="position" role="status">{position}</div>
			<p class="hint" data-spoken={pin ? undefined : ''}>{pin ? m.pin_move_hint() : m.pin_place_hint()}</p>
			<FancyButton disabled={pin === undefined} onclick={() => pin && onanswer(pin)}>
				<div class="submit">{m.submit()}</div>
			</FancyButton>
		</div>
	</div>
</PlayerLayout>

<style>
	.stack {
		height: 100%;
		display: grid;
		/* With the text set very large the picture keeps a size to aim at, and the rest scrolls. */
		grid-template-rows: auto minmax(30dvh, 1fr) auto;
		overflow-y: auto;
		container-type: size;
		--text-bar-height: 25cqh;
	}

	.board {
		position: relative;
	}

	/* Out of flow, so the picture fits the room there is instead of making more, which
	   would push the button off a phone on its side. */
	.fill {
		position: absolute;
		inset: 0.5em;
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
		padding: 0.6em 1em 1em;
		font-size: 1.2em;
		/* As wide as the controls of every other question. */
		box-sizing: border-box;
		width: min(30em, 100%);
		margin-inline: auto;
	}

	.hint {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
		opacity: 0.75;
	}

	.position {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.submit {
		padding: 0.2em 0.6em;
	}

	/* On its side, a phone has the room next to the picture, not above and below it. */
	@media (max-height: 30rem) and (min-width: 25rem) and (min-aspect-ratio: 3 / 2) {
		.stack {
			grid-template: 1fr auto auto 1fr / minmax(0, 1fr) minmax(0, 1fr);
			column-gap: 1em;
			--text-bar-width: 48cqw;
			--text-bar-height: 50cqh;
		}

		.board {
			grid-column: 1;
			grid-row: 1 / -1;
		}

		.question {
			grid-column: 2;
			grid-row: 2;
		}

		.actions {
			grid-column: 2;
			grid-row: 3;
			/* As the controls of every other question are. */
			font-size: 1.07em;
			padding-block: 0.5em;
		}
	}
</style>
