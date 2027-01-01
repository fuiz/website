<script lang="ts">
	import LeaderboardRecord from '$lib/game/LeaderboardRecord.svelte';
	import { formatNumber } from '$lib/language/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import { medalColors } from '$lib/ui/palette';
	import Medal from '~icons/ui/medal';
	import PhoneFrame from './PhoneFrame.svelte';

	/**
	 * The scores between two questions: everyone's on the big screen, and on three of the phones
	 * the place that player has.
	 */
	const players: [string, number][] = [
		['Mia', 2940],
		['Omar', 2710],
		['Lena', 2480],
		['Yuki', 1930],
		['Sam', 1250]
	];
	/** The first, one without a medal and, where there is room, one more */
	const phones = [0, 3, 1];
	const medals = [m.first(), m.second(), m.third()];
</script>

<div class="game" inert aria-hidden="true">
	<div class="big">
		<div class="title">{m.scores()}</div>
		<div class="board">
			{#each players as [name, score], index (name)}
				<span class="place">{index + 1}</span>
				<div class="row"><LeaderboardRecord {name} {score} duration={0} delay={0} /></div>
			{/each}
		</div>
	</div>
	{#each phones as player (player)}
		{const [name, score] = $derived(players[player])}
		<div class="phone" style:order={player}>
			<PhoneFrame>
				<div class="screen">
					<div class="who"><span>{name}</span><span>{formatNumber(score)}</span></div>
					<div class="place-of" style:--medal={medalColors[player] ?? 'var(--on-surface)'}>
						{#if player < medals.length}
							<div class="medal">
								<Medal height="6em" width="6em" />
								{medals[player]}
							</div>
						{:else}
							<div class="rank">#{player + 1}</div>
						{/if}
					</div>
				</div>
			</PhoneFrame>
		</div>
	{/each}
</div>

<style>
	/* As tall as the phones beside it, whatever the width */
	.game {
		display: grid;
		grid-template-columns: minmax(0, 3.1fr) repeat(3, minmax(0, 1fr));
		gap: 1em;
	}

	.big {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		padding: 1.2em 1.6em 1.6em;
		border: 1px solid var(--outline);
		border-radius: 1rem;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
		container-type: inline-size;
	}

	.title {
		font-family: var(--alternative-font);
		font-size: 1.7em;
		font-weight: 800;
		text-align: center;
	}

	.board {
		flex: 1;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-auto-rows: minmax(2.1em, 1fr);
		align-items: center;
		gap: 0.4em 0.7em;
		margin-top: 0.7em;
		font-size: 1.2em;
	}

	.row {
		height: 100%;
	}

	.place {
		color: var(--on-surface-variant);
		font-family: var(--alternative-font);
		font-weight: 800;
	}

	.phone {
		aspect-ratio: 0.5;
	}

	.screen {
		display: flex;
		flex-direction: column;
		height: 100%;
	}

	.who {
		display: flex;
		justify-content: space-between;
		gap: 0.4em;
		padding: 0.5em 0.4em;
		font-size: 0.95em;
		font-weight: 700;
	}

	.place-of {
		flex: 1;
		display: grid;
		place-items: center;
		/* So that what is under it is in the middle of the whole phone */
		padding-bottom: 2.2em;
		font-family: var(--alternative-font);
		font-weight: 800;
	}

	/* The colours of the player's own screen: see its Leaderboard */
	.medal {
		--ink: color-mix(in srgb, var(--medal) 52%, var(--on-surface));
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2em;
		padding: 1em 1.2em 0.8em;
		font-size: 1.1em;
		border-radius: 0.8em;
		background: color-mix(in srgb, var(--medal) 20%, var(--surface-raised));
		box-shadow: var(--raised-shadow);
		color: var(--ink);
	}

	.rank {
		padding: 0.2em 0.5em;
		border-radius: 0.3em;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
		font-size: 3.4em;
		line-height: 1.2;
	}

	@media (width <= 68rem) {
		.game {
			grid-template-columns: minmax(0, 2.2fr) repeat(2, minmax(0, 1fr));
		}

		.phone:last-child {
			display: none;
		}

		.big {
			padding: 0.8em 1em 1em;
		}

		.phone {
			font-size: min(1em, 1.95vw);
		}
	}

	@media (width <= 43.75rem) {
		.game {
			grid-template-columns: repeat(2, minmax(0, 11em));
			justify-content: center;
			gap: 1rem;
		}

		.phone {
			font-size: min(0.85em, 3.4vw);
		}

		.big {
			grid-column: 1 / -1;
		}
	}
</style>
