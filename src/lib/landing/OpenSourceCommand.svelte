<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import Code from '~icons/material-symbols/code-rounded';
	import ShowcaseButton from './ShowcaseButton.svelte';
	import ShowcaseText from './ShowcaseText.svelte';

	// "Always Open Source", as just the one command that gets you the code,
	// in a thin outlined line with a cursor at its end, as if just typed.
	const REPOSITORY = 'https://gitlab.com/fuiz/website';
	const COMMAND = `git clone ${REPOSITORY}`;
</script>

<section class="source">
	<ShowcaseText title={m.always_open()} description={m.always_open_desc()}>
		<ShowcaseButton href={REPOSITORY} icon={Code} label={m.view_on_gitlab()} palette={4} />
	</ShowcaseText>

	<div class="picture" aria-hidden="true" dir="ltr">
		<div class="line">
			<span class="prompt">$</span>
			<span>
				{COMMAND}<span class="cursor"></span>
			</span>
		</div>
	</div>
</section>

<style>
	.source {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: center;
		gap: 3em;
		max-width: 64em;
		margin: auto;
		padding: 5em 1.5em;
	}

	@media (width <= 50em) {
		.source {
			grid-template-columns: minmax(0, 1fr);
			padding-block: 4em;
		}
	}

	.picture {
		display: flex;
		justify-content: center;
		min-width: 0;
		container-type: inline-size;
	}

	.line {
		/* The GitLab button's purple, lifted towards the ink so it still shows
		   on the dark page. */
		--accent: color-mix(in srgb, var(--btn-bg-4) 70%, var(--on-surface));
		display: flex;
		gap: 0.7em;
		box-sizing: border-box;
		/* the address stays on one line */
		width: min(100%, 26em);
		padding: 0.9em 1.1em;
		border: 2px solid color-mix(in srgb, var(--on-surface) 28%, transparent);
		border-radius: 0.8em;
		font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
		font-size: min(1em, 4.2cqi);
		overflow-wrap: anywhere;
	}

	.prompt {
		color: var(--accent);
		font-weight: 700;
	}

	.cursor {
		/* takes no room, so it never breaks the line it is on */
		position: absolute;
		width: 0.55em;
		height: 1.1em;
		margin-inline-start: 0.1em;
		background: var(--accent);
	}
</style>
