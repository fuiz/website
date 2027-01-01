<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import MissingQuiz from '$lib/feedback/MissingQuiz.svelte';
	import StorageBlocked from '$lib/feedback/StorageBlocked.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import { canPractice } from '$lib/question-types/slides';
	import Practice from '../../../play/Practice.svelte';

	let { data } = $props();

	let config = $derived(data.quiz?.config);
	let title = $derived(config?.title.trim() || m.untitled());
	let quizHref = $derived(resolve(localizeHref(`/quiz/${page.params.id}`)));
	let isOffered = $derived(config !== undefined && canPractice(config));

	// By an old address: its questions have been changed since
	onMount(() => {
		if (config && !isOffered) goto(quizHref, { replaceState: true });
	});
</script>

<PageHead title={config ? `${title} | Fuiz` : undefined} />

{#if data.blocked}
	<StorageBlocked />
{:else if !config}
	<MissingQuiz />
{:else if isOffered}
	<Practice {config} {title} leaveHref={quizHref} />
{/if}
