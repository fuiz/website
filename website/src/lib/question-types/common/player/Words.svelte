<script lang="ts">
	/** An answer that the player wrote or set, as it looks wherever it is given back to them. */
	let { text }: { text: string } = $props();
</script>

<span data-keep="mine">{text}</span>

<style>
	/* What moves needs a box of its own, with room around the words for the colour it had. */
	span {
		display: inline-block;
		max-width: 100%;
		box-sizing: border-box;
		margin-inline: -0.3em;
		padding-inline: 0.3em;
		border-radius: 0.3em;
		text-decoration: inherit;
	}
</style>
