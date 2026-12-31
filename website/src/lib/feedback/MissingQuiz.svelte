<script lang="ts">
	import { resolve } from '$app/paths';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';
	import ErrorPage from './ErrorPage.svelte';
</script>

<!-- A link to a quiz that is saved on another device, or was deleted from this one. -->
<ErrorPage
	title={m.missing_fuiz()}
	detail={m.missing_fuiz_detail()}
	action={{ label: m.your_quizzes(), href: resolve(localizeHref('/create')) }}
/>
