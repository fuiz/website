<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { scale } from 'svelte/transition';
	import * as m from '$lib/paraglide/messages.js';
	import type { TeamRoster } from '$lib/question-types/host/types';

	let {
		teams,
		dense = undefined
	}: {
		teams: TeamRoster[];
		/** Force the tighter layout; otherwise it kicks in once teams outgrow a row. */
		dense?: boolean;
	} = $props();

	// A handful of teams get room to breathe; a classroom's worth has to fit.
	const compact = $derived(dense ?? teams.length > 4);

	/** The most cards in a row, so a few teams share one, or fill two rows evenly. */
	const columns = $derived(teams.length <= 3 ? teams.length : Math.ceil(teams.length / 2));
</script>

<div class={['teams', { compact }]} style:--columns={columns}>
	{#each teams as team (team.name)}
		<div
			class="team"
			in:scale={{ start: 0.9, duration: prefersReducedMotion.current ? 0 : 220, easing: cubicOut }}
			out:scale={{ start: 0.9, duration: prefersReducedMotion.current ? 0 : 120, easing: cubicOut }}
		>
			<h2 class="name"><bdi>{team.name}</bdi></h2>
			{#if team.members.length > 0}
				<div class="members">
					{#each team.members as member (member.name)}
						<span
							class="member"
							class:offline={!member.connected}
							title={member.connected ? undefined : m.member_offline()}
						>
							<bdi>{member.name}</bdi>
							{#if !member.connected}
								<span class="for-screen-readers">({m.member_offline()})</span>
							{/if}
						</span>
					{/each}
				</div>
			{/if}
		</div>
	{/each}
</div>

<style>
	.teams {
		display: grid;
		--gap: 0.8em;
		--narrowest: 11em;
		grid-template-columns: repeat(
			auto-fit,
			minmax(
				min(max(var(--narrowest), (100% - var(--gap) * (var(--columns) - 1)) / var(--columns)), 100%),
				1fr
			)
		);
		gap: var(--gap);
		width: 100%;
		/* One or two teams would be bars across the screen, with their names at one end. */
		max-width: calc(var(--columns) * 22em);
		align-content: center;
	}

	.teams.compact {
		--gap: 0.5em;
		--narrowest: 9.5em;
	}

	/* Grouping only: a tint rather than an outline, so the members stay the
	   thing you look at, the way they are on the lobby screen. */
	.team {
		background: var(--surface-container-low);
		border-radius: 0.8em;
		padding: 0.5em 0.6em;
		animation: card var(--appear) var(--ease-out);
	}

	/* The card comes up around its members, who may be on their way into it. */
	@keyframes card {
		from {
			background-color: transparent;
		}
	}

	@keyframes title {
		from {
			opacity: 0;
		}
	}

	.name {
		margin: 0 0 0.3em;
		font-size: 1em;
		font-weight: bold;
		overflow-wrap: anywhere;
		animation: title var(--appear) var(--ease-out);
	}

	.compact .name {
		font-size: 0.9em;
	}

	.members {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3em;
	}

	/* Same pill as a player on the lobby screen: filled, unbordered, bold. */
	.member {
		background: var(--surface-container-high);
		padding: 0.3em 0.6em;
		border-radius: 0.6em;
		font-weight: bold;
		font-size: 0.8em;
		/* Over the cards it passes on its way in. */
		position: relative;
		z-index: 1;
		/* The same height whatever script the name is in. */
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.compact .member {
		font-size: 0.7em;
	}

	.for-screen-readers {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Struck through rather than only faded, so a missing player reads as absent
	   on a projector and without relying on colour. */
	.member.offline {
		opacity: 0.7;
		text-decoration: line-through;
	}
</style>
