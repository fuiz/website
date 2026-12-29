<script lang="ts">
	import { page } from '$app/state';
	import MissingQuiz from '$lib/feedback/MissingQuiz.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Options from './Options.svelte';

	let { data } = $props();

	let id = $derived(parseInt(page.params.id ?? '', 10));
</script>

{#if Number.isNaN(id)}
	<PageHead />
	<MissingQuiz />
{:else}
	<Options {id} quiz={data.quiz.read} />
{/if}
