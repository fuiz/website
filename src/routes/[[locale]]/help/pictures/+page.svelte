<script lang="ts">
	import planet from '$lib/assets/example_planet.svg';
	import PinBoard from '$lib/game/PinBoard.svelte';
	import HelpLink from '$lib/help/HelpLink.svelte';
	import HelpPage from '$lib/help/HelpPage.svelte';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';

	const pins = [
		{ x: 0.5, y: 0.37 },
		{ x: 0.44, y: 0.5 },
		{ x: 0.57, y: 0.6 },
		{ x: 0.24, y: 0.66 },
		{ x: 0.78, y: 0.38 }
	];
</script>

<HelpPage slug="pictures" description="How to put pictures into a question or its answers, and where to find free ones.">
	<h2 id="add-your-own-picture">Add your own picture</h2>
	<p>
		In the question, press <b>{m.open_image()}</b>. In a multiple choice question, each answer can have a picture too. You can also drop a file on the page, or paste a
		picture you copied. PNG, JPEG, GIF, WebP, AVIF and SVG files work, up to
		{limits.fuiz.maxImageSize / 1_000_000} MB each.
	</p>

	<h2 id="find-a-free-picture">Find a free picture</h2>
	<p>
		Press <b>{m.find_image()}</b> and search with one or two simple words, such as “volcano”. The
		pictures come from Openverse, a collection of free pictures. You can use all of them without naming
		who made them.
	</p>

	<h2 id="describe-a-picture">Describe a picture</h2>
	<p>
		Write what the picture shows in <b>{m.image_alt()}</b>. The description is read out to players who
		can’t see the picture. Don’t give away the answer in it.
	</p>

	<h2 id="ask-about-a-picture">Ask about a picture</h2>
	<p>
		In <b>{m.pin_answer()}</b>, players tap a place on the picture. In this question the planet is
		right, and each pin is a player:
	</p>
	<div class="shown board" inert>
		<PinBoard
			media={{ Image: { Url: { url: planet, alt: '' } } }}
			{pins}
			shape={{ Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.176, radius_y: 0.317 } }}
			showShape
		/>
	</div>
	<p>
		To ask for a place without a right answer, choose <b>{m.drop_pin()}</b>. See
		<HelpLink to="/help/questions">Kinds of questions</HelpLink>.
	</p>
</HelpPage>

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
