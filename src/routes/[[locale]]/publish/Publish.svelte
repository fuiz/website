<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { addIds } from '$lib/ids';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime.js';
	import { lintProblemMessages, onlyProblemSlide } from '$lib/question-types/lintMessages';
	import { type ExportedFuiz } from '$lib/storage';
	import { type Base64Media, type FullOnlineFuiz, getMedia } from '$lib/types';
	import ArrowBack from '~icons/material-symbols/arrow-back';
	import type { PublishingState } from '../../api/library/publish-stream/types';
	import { publishDraft } from './draft';
	import PublishForm from './PublishForm.svelte';
	import PublishLoginRequired from './PublishLoginRequired.svelte';
	import PublishSubmitted from './PublishSubmitted.svelte';

	let {
		creation = $bindable(),
		id
	}: {
		creation: ExportedFuiz;
		id: number;
	} = $props();

	/**
	 * Same gate the editor applies before hosting: a quiz with unanswerable questions should
	 * not reach the public library either. Linted on the id-ed shape because `removeIds`
	 * flattens type-answer and order answers to bare strings, which the rules would misread
	 * as empty.
	 */
	let lintMessage = $derived(lintProblemMessages(addIds(creation.config)));
	/** A way straight to the problem, when only one slide has one */
	let fixSlide = $derived(onlyProblemSlide(addIds(creation.config)));
	let fix = $derived(
		fixSlide === undefined
			? undefined
			: {
					label: m.go_to_slide(),
					href: `${resolve(localizeHref(`/quiz/${id}/edit`))}?slide=${fixSlide + 1}`
				}
	);

	const draft = untrack(() => publishDraft(id));
	const kept = draft.fields();

	let author = $state(kept?.author ?? '');
	let subjects = $state<string[]>(kept?.subjects ?? []);
	let grades = $state<string[]>(kept?.grades ?? []);
	let lang = $state<string>(kept?.language ?? getLocale());
	let confirmed = $state<string[]>(kept?.confirmed ?? []);
	let accountName = $state(kept?.accountName);

	$effect(() => {
		if (prUrl) draft.forget();
		else draft.keepFields({ author, language: lang, subjects, grades, confirmed, accountName });
	});

	let loginUrl = $derived(
		`${resolve('/api/git/login')}?provider=gitlab&return=${encodeURIComponent(page.url.pathname + page.url.search)}`
	);

	let gitAuthStatus = $state<{
		authenticated: boolean;
		provider: string | null;
		user?: { username: string; name: string };
	}>();

	let prUrl = $state<string>();

	let publishError = $state<string>();
	/** The sign-in ran out while the form was filled in */
	let signedOut = $state(false);

	let publishingState = $state<PublishingState | null>(null);

	/** True from the moment the checklist is confirmed until the publish ends either way. */
	let publishing = $state(false);

	const steps: { state: PublishingState; label: () => string }[] = [
		{ state: 'generating-keywords', label: m.publishing_keywords },
		{ state: 'forking', label: m.publishing_fork },
		{ state: 'creating-branch', label: m.publishing_branch },
		{ state: 'uploading', label: m.publishing_files },
		{ state: 'creating-pr', label: m.publishing_merge_request }
	];

	/**
	 * What the publish button shows while it works: how many steps are behind
	 * it, or nothing to count yet while the quiz is still being sent.
	 */
	let progress = $derived.by(() => {
		if (!publishing) return undefined;
		const index = steps.findIndex((step) => step.state === publishingState);
		if (index === -1) return { label: m.submit_for_review(), value: undefined };
		return { label: steps[index].label(), value: index / steps.length };
	});

	$effect(() => {
		fetch('/api/git/status')
			.then((res) => res.json())
			.then((status) => {
				gitAuthStatus = status;
				if (!status.authenticated || !status.user) return;
				// The name of an account signed in before goes with it; a typed one stays
				if (!author || author === accountName) {
					author = accountName = status.user.name || status.user.username;
				}
			})
			.catch((err) => {
				console.error('Failed to check Git auth status:', err);
			});
	});

	/** Each slide image once, first slide first */
	let images = $derived.by(() => {
		const list: Base64Media[] = [];
		for (const slide of creation.config.slides) {
			const media = getMedia(slide);
			if (!media || !('Base64' in media.Image)) continue;
			const data = media.Image.Base64.data;
			if (!list.some((m) => m.Image.Base64.data === data)) list.push(media as Base64Media);
		}
		return list;
	});

	/** The picked cover (null for none); until one is picked, the first slide image */
	let chosenCover = $state.raw<Base64Media | null | undefined>(untrack(() => draft.cover(images)));
	let cover = $derived(chosenCover === undefined ? images[0] : chosenCover);

	/** What to tell the author about the server's reason for not starting. */
	function publishProblem(code: string | undefined): string {
		switch (code) {
			case 'git_auth_required':
				return m.publish_signed_out();
			case 'publish_not_configured':
				return m.publish_unavailable();
			case 'invalid_cover':
				return m.publish_bad_cover();
			case 'too_big':
				return m.publish_too_big();
			default:
				return m.publish_failed();
		}
	}

	async function publish() {
		publishError = undefined;
		signedOut = false;
		publishing = true;

		const fuiz: FullOnlineFuiz = {
			author: author.trim(),
			subjects,
			grades,
			language: lang,
			config: creation.config,
			// the first slide image is the cover without saying so; none has to be said
			...(cover === null && images.length > 0 ? { cover: null } : {}),
			...(cover && cover.Image.Base64.data !== images[0]?.Image.Base64.data ? { cover } : {})
		};

		try {
			const initResponse = await fetch('/api/library/publish-init', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ fuiz })
			});

			if (!initResponse.ok) {
				const { error } = await initResponse.json().catch(() => ({ error: undefined }));
				publishing = false;
				publishError = publishProblem(error);
				signedOut = error === 'git_auth_required';
				return;
			}

			const { jobId } = await initResponse.json();

			publishingState = 'generating-keywords';

			const eventSource = new EventSource(`/api/library/publish-stream?job=${jobId}`);

			eventSource.addEventListener('progress', (e) => {
				const data = JSON.parse(e.data);
				publishingState = data.state;
			});

			eventSource.addEventListener('complete', async (e) => {
				const data = JSON.parse(e.data);
				publishing = false;
				publishingState = null;
				prUrl = data.pr_url;
				eventSource.close();
			});

			eventSource.addEventListener('error', () => {
				publishing = false;
				publishingState = null;
				publishError = m.publish_failed();
				eventSource.close();
			});

			eventSource.onerror = () => {
				if (eventSource.readyState === EventSource.CLOSED) {
					if (publishingState !== null) {
						publishing = false;
						publishingState = null;
						publishError = m.publish_failed();
					}
				}
			};
		} catch (err) {
			publishing = false;
			publishingState = null;
			publishError = m.publish_failed();
			console.error('Publish error:', err);
		}
	}
</script>

<TypicalPage>
	<section class="page">
		<header class="head">
			<nav class="crumbs">
				<a href={resolve(localizeHref(`/quiz/${id}/edit`))}>
					<ArrowBack height="1.1em" width="1.1em" />
					{m.back_to_editor()}
				</a>
			</nav>
			{#if !prUrl && !(gitAuthStatus && !gitAuthStatus.authenticated)}
				<h1>{m.publish_to_library()}</h1>
				<p class="lede">{m.publish_lede()}</p>
			{/if}
		</header>
		{#if prUrl}
			<PublishSubmitted {prUrl} title={creation.config.title} />
		{:else if gitAuthStatus && !gitAuthStatus.authenticated}
			<PublishLoginRequired
				gitLoginUrl={loginUrl}
			/>
		{:else}
			<PublishForm
				title={creation.config.title}
				slidesCount={creation.config.slides.length}
				{images}
				bind:cover={() => cover, (picked) => {
					chosenCover = picked;
					draft.keepCover(picked ?? null, images);
				}}
				blocked={lintMessage}
				fix={fix ?? (signedOut ? { label: m.connect_gitlab(), href: loginUrl } : undefined)}
				{publishError}
				{progress}
				bind:author
				bind:lang
				bind:subjects
				bind:grades
				bind:confirmed
				onSubmit={publish}
			/>
		{/if}
	</section>
</TypicalPage>

<style>
	/* Same width, gutter and back link as the library's quiz page */
	.page {
		width: 100%;
		max-width: 110ch;
		margin: 0 auto;
		padding: 1em 0.6em 2em;
		box-sizing: border-box;
	}

	.head {
		display: flex;
		flex-direction: column;
		gap: 1em;
		margin-bottom: 1.5em;
	}

	.crumbs a {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		padding-block: 0.3em;
		padding-inline: 0.4em 0.6em;
		margin-inline-start: -0.4em;
		border-radius: 0.5em;
		color: inherit;
		text-decoration: none;
		opacity: 0.8;
		transition:
			background var(--quick) var(--ease-out),
			opacity var(--quick) var(--ease-out);
	}

	.crumbs a:where(:hover, :focus-visible) {
		background: var(--hover);
		opacity: 1;
	}

	.crumbs a:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 1px;
	}

	/* back points the other way where text runs right to left */
	.crumbs a:dir(rtl) :global(svg) {
		transform: scaleX(-1);
	}

	h1 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: clamp(1.6em, 3.2vw, 2em);
		line-height: 1.15;
	}

	.lede {
		margin: -0.6em 0 0;
		max-width: 60ch;
		opacity: 0.75;
		line-height: 1.4;
	}
</style>
