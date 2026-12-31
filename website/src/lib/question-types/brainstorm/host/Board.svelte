<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import ResponseList, { type Response } from '$lib/game/ResponseList.svelte';

	/**
	 * The board of ideas, in the same place through collecting, voting and
	 * results, so the room isn't left looking for an idea that moved. The line
	 * above it keeps its height when there is nothing to say.
	 */
	let {
		responses,
		note = '',
		emptyMessage = undefined,
		emptyIcon = undefined,
		badgeLabel = undefined
	}: {
		responses: Response[];
		note?: string;
		emptyMessage?: string | undefined;
		emptyIcon?: ComponentProps<typeof ResponseList>['emptyIcon'] | undefined;
		badgeLabel?: string | undefined;
	} = $props();
</script>

<div class="wrap" data-replaces="picture">
	<div class="note" data-spoken data-appear>{note}</div>
	<div class="board">
		<ResponseList {responses} {emptyMessage} {emptyIcon} {badgeLabel} />
	</div>
</div>

<style>
	.wrap {
		flex: 1;
		height: 100%;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}

	.note {
		box-sizing: border-box;
		min-height: 2.3em;
		text-wrap: balance;
		padding: 0.4em;
		text-align: center;
		opacity: 0.7;
		font-family: var(--alternative-font);
	}

	@media (min-width: 601px) {
		.note {
			font-size: 1.2em;
		}
	}

	.board {
		flex: 1;
		min-height: 0;
	}
</style>
