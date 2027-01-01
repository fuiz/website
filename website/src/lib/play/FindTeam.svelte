<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/common/player/PlayerLayout.svelte';
	import { teamPalette } from './teamPalette';

	let {
		name,
		teamName,
		teammates
	}: {
		name: string;
		teamName: string;
		/** Everyone else on the team. */
		teammates: string[];
	} = $props();

	// A long word shrinks the name rather than being cut in two.
	let longest = $derived(
		Math.max(...teamName.split(/[\s-]+/).map((word) => Array.from(word).length))
	);
</script>

<PlayerLayout {name} centered leaves>
	<div class="screen">
		<div class="content" data-spoken>
			<h1>{m.find_your_team()}</h1>
			<!-- One colour a team, so teammates can spot each other's phones. -->
			<div
				data-appear
				class={['team', `palette-${teamPalette(teamName)}`]}
				style:--longest={longest}
				dir="auto"
			>
				<div class="team-name">{teamName}</div>
			</div>
			{#if teammates.length > 0}
				<ul aria-label={m.your_teammates()}>
					{#each teammates as teammate, index (index)}
						<li data-keep={`mate:${teammate}`} data-appear="1"><bdi>{teammate}</bdi></li>
					{/each}
				</ul>
				<p>{m.first_answer_counts()}</p>
			{/if}
		</div>
	</div>
</PlayerLayout>

<style>
	/* The screen scrolls, not a box in the middle of it. */
	.screen {
		width: 100%;
		max-height: 100%;
		display: flex;
		overflow-y: auto;
	}

	.content {
		box-sizing: border-box;
		width: min(24em, 100%);
		margin: auto;
		display: flex;
		flex-direction: column;
		gap: 1em;
		padding: 1em;
		text-align: center;
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: min(1.5em, 8.5vw);
		line-height: 1.2;
		text-wrap: balance;
	}

	.team {
		container-type: inline-size;
		padding: 2.4em 1.2em;
		border-radius: 1.2em;
		background: var(--btn-bg);
		box-shadow: 0 0.36em 0 var(--btn-deep);
		color: var(--palette-light);
		font-family: var(--alternative-font);
		font-weight: 800;
		line-height: 1.15;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}

	@media (max-height: 30em) {
		.team {
			padding-block: 1em;
		}
	}

	.team-name {
		font-size: clamp(0.9em, 100cqi / (var(--longest) * 0.68), 2.4em);
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.5em;
		margin: 0.2em 0 0;
		padding: 0;
		list-style: none;
	}

	p {
		margin: 0;
		color: var(--on-surface-variant);
		text-wrap: balance;
	}

	li {
		padding: 0.35em 0.8em;
		border-radius: 0.6em;
		background: var(--surface-container-high);
		font-size: 1.2em;
		font-weight: 600;
		/* The same height whatever script the name is in. */
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
</style>
