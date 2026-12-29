<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import FancyAnchorButton from '$lib/ui/FancyAnchorButton.svelte';

	let { gitLoginUrl }: { gitLoginUrl: string } = $props();
</script>

<div class="card">
	<h1>{m.connect_gitlab_title()}</h1>
	<p class="desc">{m.connect_gitlab_desc()}</p>
	<div class="cta">
		<FancyAnchorButton href={gitLoginUrl} palette="gitlab">
			<span class="cta-label">{m.connect_gitlab()}</span>
		</FancyAnchorButton>
	</div>
</div>

<style>
	.card {
		min-height: 45vh;
		max-width: 26em;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.6em;
		text-align: center;
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.6em;
		line-height: 1.2;
	}

	.desc {
		margin: 0 0 0.6em;
		opacity: 0.7;
		line-height: 1.45;
	}

	.cta-label {
		display: block;
		font-family: var(--alternative-font);
		padding: 0 1em;
	}
</style>
