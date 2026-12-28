<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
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
</script>

<PlayerLayout {name} centered>
	<div class="screen">
		<h1>{m.find_your_team()}</h1>
		<!-- One colour a team, so teammates can spot each other's phones. -->
		<div class={['team', `palette-${teamPalette(teamName)}`]} dir="auto">{teamName}</div>
		{#if teammates.length > 0}
			<ul aria-label={m.your_teammates()}>
				{#each teammates as teammate, index (index)}
					<li><bdi>{teammate}</bdi></li>
				{/each}
			</ul>
			<p>{m.first_answer_counts()}</p>
		{/if}
	</div>
</PlayerLayout>

<style>
	.screen {
		box-sizing: border-box;
		width: min(24em, 100%);
		max-height: 100%;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 1em;
		padding: 1em;
		text-align: center;
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.5em;
		line-height: 1.2;
		text-wrap: balance;
	}

	.team {
		padding: 1em 0.5em;
		border-radius: 0.5em;
		background: var(--btn-bg);
		box-shadow: 0 0.15em 0 var(--btn-deep);
		color: var(--palette-light);
		font-family: var(--alternative-font);
		font-size: 2.4em;
		font-weight: 800;
		line-height: 1.15;
		overflow-wrap: anywhere;
		text-wrap: balance;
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
