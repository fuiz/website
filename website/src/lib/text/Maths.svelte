<script lang="ts">
	import { onMount } from 'svelte';
	import { plainMaths } from './markup';
	import { joinRoots } from './roots';
	import { drawer, loadDrawer } from './temml';

	let { latex }: { latex: string } = $props();

	let plain = $derived(plainMaths(latex));

	let temml = $state.raw(drawer());

	onMount(() => {
		// Without it, the plain text stays
		if (!temml)
			loadDrawer().then(
				(loaded) => {
					temml = loaded;
				},
				() => {}
			);
	});

	let drawn = $derived.by(() => {
		try {
			// Quizzes come from anybody: no links or styles in them, and nothing that grows forever
			const markup = temml?.renderToString(`\\displaystyle ${latex}`, {
				trust: false,
				strict: false,
				throwOnError: true,
				maxExpand: 100,
				maxSize: [20, 20]
			});
			return markup && joinRoots(markup);
		} catch {
			// Halfway through writing it, or a mistake in it: better as it is written than gone
			return undefined;
		}
	});
</script>

<span class={['maths', { long: plain.length > 40 }]} dir="ltr" role="img" aria-label={plain}>
	{#if drawn}
		<!-- Made by Temml from the text, which it escapes -->
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html drawn}
	{:else}{plain}{/if}
</span>

<style>
	/* With room above and under a fraction, for when there is another on the next line */
	.maths {
		display: inline-block;
		padding-block: 0.12em;
		white-space: nowrap;
	}

	/* Rather than run off a phone */
	.long {
		max-width: 100%;
		overflow: auto hidden;
		vertical-align: middle;
	}
</style>
