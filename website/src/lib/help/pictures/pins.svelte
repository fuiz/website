<script lang="ts">
	import planet from '$lib/assets/example_planet.svg';
	import PinBoard from '$lib/question-types/pin/shared/PinBoard.svelte';

	const pins = [
		{ x: 0.5, y: 0.37 },
		{ x: 0.44, y: 0.5 },
		{ x: 0.57, y: 0.6 },
		{ x: 0.24, y: 0.66 },
		{ x: 0.78, y: 0.38 }
	];
</script>

<div class="shown board" inert>
	<PinBoard
		media={{ Image: { Url: { url: planet, alt: '' } } }}
		{pins}
		shape={{ Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.176, radius_y: 0.317 } }}
		showShape
	/>
</div>

<style>
	/* The picture is the whole card */
	.shown.board {
		aspect-ratio: 1.8;
		padding: 0;
		overflow: hidden;
		background: #1d2350;
	}

	.board :global(.frame) {
		width: 100%;
		height: 100%;
		border-radius: 0;
	}
</style>
