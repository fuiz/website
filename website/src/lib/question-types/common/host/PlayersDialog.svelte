<script lang="ts">
	import { onDestroy } from 'svelte';
	import Modal from '$lib/feedback/Modal.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Close from '~icons/ui/close';
	import { getHostTeamRosters } from './types';

	const teamRosters = getHostTeamRosters();

	const id = $props.id();

	let modal = $state<Modal>();
	let refresh: ReturnType<typeof setInterval> | undefined;

	/** How long a pressed name waits for the second press that removes it. */
	const ARMED_MS = 4000;

	/** The name pressed once. Removing somebody takes their points too, so it asks first. */
	let armed = $state<string>();

	$effect(() => {
		if (armed === undefined) return;
		const timer = setTimeout(() => {
			armed = undefined;
		}, ARMED_MS);
		return () => clearTimeout(timer);
	});

	function press(name: string) {
		if (armed !== name) {
			armed = name;
			return;
		}
		armed = undefined;
		teamRosters?.remove(name);
	}

	/** How often an open list re-asks the server. */
	const REFRESH_MS = 4000;

	export function open() {
		clearInterval(refresh);
		teamRosters?.request();
		// Kept fresh while it is open. Whether a member is still connected is the
		// one thing here with no event behind it — a player dropping mid-game
		// tells the host nothing — so a single snapshot would go stale under the
		// host as they read it.
		refresh = setInterval(() => teamRosters?.request(), REFRESH_MS);
		modal?.open();
	}

	function onclose() {
		clearInterval(refresh);
		refresh = undefined;
	}

	// The quiz can move on with the list open, and this screen goes without closing it.
	onDestroy(onclose);

	let teams = $derived(teamRosters?.list);
	let inTeams = $derived(teamRosters?.enabled === true);
</script>

<Modal bind:this={modal} width="min({(teams?.length ?? 0) > 4 ? 90 : 52}ch, calc(100vw - var(--safe-x) - 2em))" labelledby="{id}-title" {onclose}>
	<h2 class="modal-title" id="{id}-title">{inTeams ? m.team_rosters() : m.number_of_players()}</h2>
	{#if !teams}
		<div class="empty">{inTeams ? m.loading_teams() : m.loading()}</div>
	{:else if teams.length === 0}
		<div class="empty">{inTeams ? m.no_teams() : m.waiting_for_players()}</div>
	{:else}
		<div class="teams-list">
			{#each teams as team (team.name)}
				{const online = $derived(team.members.filter((member) => member.connected).length)}
				<section class="team">
					<div class="team-header">
						{#if inTeams}<h3 class="team-name" dir="auto">{team.name}</h3>{/if}
						<span class={['team-count', { short: online < team.members.length }]}>
							{m.team_connected_count({ online, total: team.members.length })}
						</span>
					</div>
					<div class="members">
						{#each team.members as member (member.name)}
							{const removal = $derived(m.remove_player({ name: member.name }))}
							<button
								type="button"
								class={['member', { offline: !member.connected, armed: armed === member.name }]}
								title={removal}
								onclick={() => press(member.name)}
								onblur={() => {
									armed = undefined;
								}}
							>
								<bdi>{armed === member.name ? removal : member.name}</bdi>
								{#if !member.connected}
									<span class="sr-only">({m.member_offline()})</span>
								{/if}
								<Close height="0.9em" width="0.9em" aria-hidden="true" />
							</button>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</Modal>

<style>
	.modal-title {
		font-family: var(--alternative-font);
		margin: 0 0 0.7em;
		font-size: 1.25em;
		/* The room above it is the dialog's own, as at the sides */
		text-box: trim-start cap alphabetic;
	}

	.empty {
		opacity: 0.7;
		padding: 0.5em 0;
	}

	.teams-list {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(15em, 100%), 1fr));
		gap: 0.9em 1.6em;
	}

	.team {
		min-width: 0;
	}

	.team-header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 0.8em;
		margin-bottom: 0.3em;
	}

	.team-name {
		overflow-wrap: anywhere;
		font-family: var(--alternative-font);
		font-size: 1em;
		margin: 0;
	}

	.team-count {
		font-size: 0.85em;
		opacity: 0.7;
		white-space: nowrap;
	}

	/* The reason the list exists: a team playing a member short. */
	.team-count.short {
		color: var(--danger);
		opacity: 1;
	}

	.members {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35em;
	}

	.member {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		cursor: pointer;
		color: inherit;
		font-size: inherit;
		text-align: start;
		padding: 0.2em 0.45em 0.2em 0.6em;
		border-radius: 0.4em;
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		background: var(--surface-container-high);
		font-family: var(--alternative-font);
		/* The same height whatever script the name is in. */
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.member > :global(svg) {
		flex: none;
		opacity: 0.55;
	}

	.member:hover,
	.member:focus-visible {
		background-image: linear-gradient(var(--hover), var(--hover));
	}

	.member:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}

	/* Struck through rather than merely faded, so it reads as absent on a
	   projector and without relying on colour alone. */
	.member.offline {
		opacity: 0.7;
	}

	.member.offline:not(.armed) > bdi {
		text-decoration: line-through;
	}

	.member.armed {
		opacity: 1;
		background: var(--danger-container);
		color: var(--on-danger-container);
	}
</style>
