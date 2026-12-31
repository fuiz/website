<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import ErrorPage from './ErrorPage.svelte';
</script>

<!-- Quizzes and reports live in the browser's storage, which it can refuse to open. -->
<ErrorPage title={m.storage_blocked()} detail={m.storage_blocked_detail()} retry />
