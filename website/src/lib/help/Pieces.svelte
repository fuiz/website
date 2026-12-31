<script lang="ts">
	import Anchor from '$lib/navigation/Anchor.svelte';
	import type { Piece } from './article';
	import HelpLink from './HelpLink.svelte';

	/** The words of a sentence, with what is in it */
	let { pieces }: { pieces: Piece[] } = $props();
</script>

{#each pieces as { text, bold, code, to }, index (index)}
	{#if bold}<b>{text}</b>{:else if code}<code dir="ltr">{text}</code
		>{:else if to?.startsWith('/')}<HelpLink to={to as '/'}>{text}</HelpLink>{:else if to}<Anchor
			href={to}>{text}</Anchor
		>{:else}{text}{/if}
{/each}
