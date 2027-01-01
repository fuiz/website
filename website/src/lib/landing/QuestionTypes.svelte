<script lang="ts">
	import planet from '$lib/assets/example_planet.svg';
	import SliderTrack from '$lib/game/SliderTrack.svelte';
	import TextAnswerButton from '$lib/game/TextAnswerButton.svelte';
	import WordCloud from '$lib/game/WordCloud.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import PinBoard from '$lib/question-types/pin/shared/PinBoard.svelte';
	import type { PinPoint } from '$lib/types';
	import { letters } from '$lib/ui/textWidth';
	import { arrive } from './arrive';

	/** Four of the other kinds of questions, as the big screen shows what the room answered. */
	const list = (text: string) => text.split('|').map((part) => part.trim());

	const pins: PinPoint[] = [
		[0.5, 0.37],
		[0.44, 0.47],
		[0.56, 0.45],
		[0.5, 0.55],
		[0.41, 0.6],
		[0.6, 0.6],
		[0.54, 0.69],
		[0.46, 0.73],
		[0.24, 0.66],
		[0.78, 0.38],
		[0.7, 0.76]
	].map(([x, y]) => ({ x, y }));

	const said = [9, 8, 7, 6, 5, 4, 3, 2, 2];
	const weather = list(m.example_weather()).map((text, i) => ({ text, count: said[i] ?? 1 }));

	/**
	 * Longer words take more lines, so all are smaller for it, by the area they cover: each is
	 * as wide as it has letters and its number, and larger the more it was said.
	 */
	const COVERS = 270;
	const covered = weather.reduce(
		(sum, { text, count }) => sum + (letters(text) + 2) * (1 + count * 0.27) ** 2,
		0
	);
	const cloudSize = Math.min(1, Math.sqrt(COVERS / covered));

	const guesses = [
		[30, 1],
		[45, 1],
		[60, 2],
		[65, 1],
		[70, 3],
		[80, 4],
		[85, 2],
		[90, 3],
		[95, 3],
		[100, 8],
		[105, 3],
		[110, 1],
		[115, 1],
		[130, 1]
	].map(([value, count]) => ({ value, count }));
</script>

<!-- Pictures of the game, each named by the heading under it -->
<div class="types">
	<div>
		<div class="scene pin" inert aria-hidden="true" {@attach arrive}>
			<PinBoard
				media={{ Image: { Url: { url: planet, alt: '' } } }}
				{pins}
				shape={{ Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.176, radius_y: 0.317 } }}
				showShape
			/>
		</div>
		<h3>{m.pin_answer()}</h3>
	</div>
	<div>
		<div class="scene cloud" style:--cloud={cloudSize} inert aria-hidden="true" {@attach arrive}><WordCloud entries={weather} /></div>
		<h3>{m.word_cloud()}</h3>
	</div>
	<div>
		<div class="scene slider" inert aria-hidden="true" {@attach arrive}>
			<SliderTrack
				range={{ min: 0, max: 150, step: 5 }}
				unit="°C"
				correct={100}
				tolerance={5}
				average={88}
				distribution={guesses}
				fill
			/>
		</div>
		<h3>{m.slider()}</h3>
	</div>
	<div>
		<div class="scene order" inert aria-hidden="true" {@attach arrive}>
			<span class="axis">{m.example_small()}</span>
			<div class="sizes">
				{#each list(m.example_sizes()) as size, index (index)}
					<TextAnswerButton {index} answerText={size} correct={undefined} />
				{/each}
			</div>
			<span class="axis">{m.example_large()}</span>
		</div>
		<h3>{m.puzzle()}</h3>
	</div>
</div>

<style>
	.types {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.9em var(--gap);
	}

	.types > div {
		container-type: inline-size;
	}

	h3 {
		margin: 0.6em 0 0;
		font-family: var(--alternative-font);
		font-size: 1.3em;
		font-weight: 800;
		letter-spacing: -0.01em;
	}

	/* Everything in it grows with it, so it is the same picture at any size. */
	.scene {
		box-sizing: border-box;
		aspect-ratio: 1.8;
		overflow: hidden;
		border: 1px solid var(--outline);
		border-radius: 1rem;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
		font-size: 2.6cqi;
	}

	/* Until it is scrolled to; see `arrive`. */
	.scene:global([data-waiting]) :global(:is([data-appear], [data-drop])) {
		opacity: 0;
	}

	/* The picture is the whole card. */
	.pin {
		background: #1d2350;
		font-size: 2.9cqi;
	}

	/* As large before the picture is there, so the pins are where they belong. */
	.pin :global(.frame) {
		width: 100%;
		height: 100%;
		border-radius: 0;
	}

	.cloud {
		font-size: calc(2.3cqi * var(--cloud));
	}

	/* In step with its word, down to what can be read. */
	.cloud :global(.count) {
		font-size: max(0.45em, 0.7rem);
		opacity: 0.85;
	}

	.slider {
		/* What its labels are drawn on. */
		--surface: var(--surface-raised);
		display: flex;
		flex-direction: column;
		justify-content: center;
		padding: 1em 3em;
		font-size: 3cqi;
	}

	.order {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.45em;
		padding: 0 2em;
		font-size: 2.45cqi;
	}

	.sizes {
		display: grid;
		gap: 0.25em;
		font-size: 1.45em;
	}

	/* The name right after its symbol, as on the big screen at the top. */
	.sizes :global(.row) {
		gap: 0.35em;
		padding-inline-start: 0.2em;
	}

	.sizes :global(.symbol) {
		padding: 0;
	}

	.sizes :global(.text) {
		justify-content: start;
		text-align: start;
	}

	.axis {
		font-family: var(--alternative-font);
		font-size: 1.4em;
		font-weight: 800;
	}

	/* The buttons only get so small, so what is around them makes room. */
	@container (width < 28rem) {
		.slider {
			padding-inline: 1.5em;
			font-size: 3.7cqi;
		}

		.cloud {
			font-size: calc(2.45cqi * var(--cloud));
		}

		.order {
			gap: 0.3em;
		}

		.sizes {
			gap: 0.05em;
			font-size: 1.45em;
		}

		.axis {
			line-height: 1.1;
		}
	}

	@container (width < 19rem) {
		.sizes {
			font-size: 1.3em;
		}
	}

	@media (width <= 43.75rem) {
		.types {
			grid-template-columns: minmax(0, 1fr);
		}

		.order {
			font-size: 2.3cqi;
		}

		.cloud :global(.word:nth-child(n + 8)) {
			display: none;
		}
	}
</style>
