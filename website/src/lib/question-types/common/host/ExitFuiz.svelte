<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import FuizIcon from '~icons/custom/icon';
	import EndDialog from './EndDialog.svelte';

	let dialog = $state<EndDialog>();
</script>

<button type="button" class="exit-fuiz" onclick={() => dialog?.open()}>
	<FuizIcon height="1em" width="1em" title={m.exit()} />
	<!-- i18n-ignore -->
	<span>fuiz</span>
</button>

<EndDialog bind:this={dialog} message={m.end_fuiz_detail()} />

<style>
	.exit-fuiz {
		cursor: pointer;
		appearance: none;
		display: flex;
		padding: 0.3em 0.4em;
		gap: 2px;
		align-items: center;
		line-height: 1em;
		font-size: inherit;
		font-family: var(--alternative-font);
		background: var(--on-surface);
		color: var(--surface);
		border: none;
		border-radius: 100px;
	}

	/* The logo has room around it in its own picture */
	.exit-fuiz > :global(svg) {
		margin-inline-start: -0.15em;
	}
</style>
