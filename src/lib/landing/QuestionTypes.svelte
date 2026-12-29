<script lang="ts">
	import planet from '$lib/assets/example_planet.svg';
	import PinBoard from '$lib/game/PinBoard.svelte';
	import SliderTrack from '$lib/game/SliderTrack.svelte';
	import TextAnswerButton from '$lib/game/TextAnswerButton.svelte';
	import WordCloud from '$lib/game/WordCloud.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { PinPoint } from '$lib/types';

	/** Four of the other kinds of questions, as the big screen shows what the room answered. */
	const list = (text: string) => text.split('|').map((part) => part.trim());

	const pins: PinPoint[] = [
		[0.5, 0.42],
		[0.46, 0.5],
		[0.53, 0.52],
		[0.49, 0.58],
		[0.56, 0.45],
		[0.43, 0.41],
		[0.52, 0.36],
		[0.47, 0.64],
		[0.58, 0.56],
		[0.31, 0.6],
		[0.7, 0.35],
		[0.66, 0.68]
	].map(([x, y]) => ({ x, y }));

	const said = [9, 8, 7, 6, 5, 4, 3, 2, 2];
	const weather = list(m.example_weather()).map((text, i) => ({ text, count: said[i] ?? 1 }));

	const guesses = [
		[20, 1],
		[60, 1],
		[80, 2],
		[95, 3],
		[100, 8],
		[105, 3],
		[120, 1],
		[150, 1]
	].map(([value, count]) => ({ value, count }));
</script>

<!-- Pictures of the game, each named by the heading under it -->
<div class="types">
	<div>
		<div class="scene pin" inert aria-hidden="true">
			<PinBoard
				media={{ Image: { Url: { url: planet, alt: '' } } }}
				{pins}
				shape={{ Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.17, radius_y: 0.27 } }}
				showShape
			/>
		</div>
		<h3>{m.pin_answer()}</h3>
	</div>
	<div>
		<div class="scene cloud" inert aria-hidden="true"><WordCloud entries={weather} /></div>
		<h3>{m.word_cloud()}</h3>
	</div>
	<div>
		<div class="scene slider" inert aria-hidden="true">
			<SliderTrack
				range={{ min: 0, max: 200, step: 5 }}
				unit="°C"
				correct={100}
				tolerance={5}
				average={96}
				distribution={guesses}
				fill
			/>
		</div>
		<h3>{m.slider()}</h3>
	</div>
	<div>
		<div class="scene order" inert aria-hidden="true">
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
		gap: 1.9em 1.3em;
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
		aspect-ratio: 2;
		overflow: hidden;
		border: 1px solid var(--outline);
		border-radius: 1rem;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
		font-size: 2.6cqi;
	}

	.pin {
		padding: 1em;
	}

	.cloud {
		font-size: 2.3cqi;
	}

	.slider {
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
		gap: 0.3em;
		padding: 0.8em 2em;
		font-size: 2.45cqi;
	}

	.sizes {
		display: grid;
		gap: 0.1em;
		font-size: 1.45em;
	}

	.axis {
		font-family: var(--alternative-font);
		font-size: 1.4em;
		font-weight: 800;
	}

	@media (width <= 43.75rem) {
		.types {
			grid-template-columns: minmax(0, 1fr);
		}

		/* Some of what is in them only gets so small. */
		.scene {
			aspect-ratio: 1.7;
		}

		.order {
			font-size: 2.3cqi;
		}

		.cloud {
			font-size: 2cqi;
		}

		.cloud :global(.word:nth-child(n + 8)) {
			display: none;
		}
	}
</style>
