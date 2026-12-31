<script lang="ts">
	import { online } from 'svelte/reactivity/window';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ErrorPage from '$lib/feedback/ErrorPage.svelte';
	import PageHead from '$lib/layout/PageHead.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { localizeHref } from '$lib/paraglide/runtime';

	// The error's own message is written for developers, so only its number is shown.
	let missing = $derived(page.status === 404);
	let missingQuiz = $derived(missing && page.route.id === '/[[locale]]/library/public/[id]');
	// Stays offline until the reload, rather than turning into an unexplained error.
	let wasOffline = $state(false);
	let offline = $derived(!missing && (wasOffline || online.current === false));

	$effect(() => {
		if (missing) return;
		if (online.current === false) wasOffline = true;
		else if (wasOffline) location.reload();
	});

	/** With a copy of the site on this device, there is somewhere to go */
	let opensOffline = $derived(offline && !!navigator.serviceWorker?.controller);

	let title = $derived(
		missingQuiz
			? m.library_quiz_missing()
			: missing
				? m.page_not_found()
				: offline
					? m.offline()
					: m.something_went_wrong()
	);
</script>

<PageHead title="{title} | Fuiz" />

<ErrorPage
	{title}
	detail={missingQuiz
		? undefined
		: offline
			? m.offline_detail()
			: m.error_code({ code: page.status })}
	action={missingQuiz
		? { label: m.browse_library(), href: resolve(localizeHref('/library')) }
		: opensOffline
			? { label: m.your_quizzes(), href: resolve(localizeHref('/create')) }
			: undefined}
	retry={!missing}
/>
