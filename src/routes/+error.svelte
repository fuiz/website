<script lang="ts">
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
</script>

<PageHead title="{page.status} | Fuiz" />

<ErrorPage errorMessage="{page.status}: {page.error?.message ?? page.status.toString()}" />
