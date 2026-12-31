<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import PageHead from '$lib/layout/PageHead.svelte';
	import { localizeHref } from '$lib/paraglide/runtime';
	import Practice from '../../../../play/Practice.svelte';

	let { data } = $props();

	let quizPath = $derived(`/library/public/${page.params.id}`);
</script>

<!-- To search engines it is the same as the page of the quiz -->
<PageHead title={`${data.title} | Fuiz`} canonicalPath={quizPath} />

<Practice config={data.config} title={data.title} leaveHref={resolve(localizeHref(quizPath))} />
