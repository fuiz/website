<script lang="ts">
	import type { Snippet } from 'svelte';
	import Named from '$lib/help/Named.svelte';
	import { slideTemplates } from '../../create/slideTemplates';

	/** One kind of question, by its key among those of the editor */
	let { of, children }: { of: string; children: Snippet } = $props();

	const kind = $derived(slideTemplates.find(({ key }) => key === of));
</script>

{#if kind}
	<Named id={of} icon={kind.icon} name={kind.label()}>{@render children()}</Named>
{/if}
