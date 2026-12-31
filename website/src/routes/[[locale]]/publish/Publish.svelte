<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LibraryQuiz } from '$lib/client';
	import { guessLanguage, startingLanguage } from '$lib/guessLanguage';
	import { addIds } from '$lib/ids';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime.js';
	import { lintProblemMessages, onlyProblemSlide } from '$lib/question-types/lintMessages';
	import { questionTexts, sameQuestion } from '$lib/questionTexts';
	import { type ExportedFuiz, getCreation, loadDatabase, updateCreation } from '$lib/storage';
	import { isUntitled, librarySource, notePublished } from '$lib/toPublish';
	import { type Base64Media, type FullOnlineFuiz, getMedia } from '$lib/types';
	import type { PublishCheck } from '../../api/library/publish-check/+server';
	import type { PublishingState } from '../../api/library/publish-stream/types';
	import { publishDraft } from './draft';
	import PublishForm from './PublishForm.svelte';
	import PublishLoginRequired from './PublishLoginRequired.svelte';
	import PublishStopped from './PublishStopped.svelte';
	import PublishSubmitted from './PublishSubmitted.svelte';

	let {
		creation = $bindable(),
		id,
		account,
		others
	}: {
		creation: ExportedFuiz;
		id: number;
		/** Who is signed in to publish */
		account: { name: string } | undefined;
		/** A few from the library, to show this one among */
		others: LibraryQuiz[];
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

	const texts = untrack(() => questionTexts(creation.config));
	const guess = untrack(() => guessLanguage([creation.config.title, ...texts.flat()]));

	const draft = untrack(() => publishDraft(id));
	const kept = draft.fields();

	let author = $state(kept?.author ?? '');
	let subjects = $state<string[]>(kept?.subjects ?? []);
	let grades = $state<string[]>(kept?.grades ?? []);
	let lang = $state<string>(kept?.language ?? startingLanguage(guess, getLocale()));
	let agreed = $state(kept?.agreed ?? false);
	let accountName = $state(kept?.accountName);

	let check = $state<PublishCheck>({});

	/** Asked once the page opens, so that nobody fills in the form for nothing */
	async function checkQuiz() {
		try {
			const response = await fetch('/api/library/publish-check', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: creation.config.title,
					questions: texts.filter((question) => question.length > 0).map(sameQuestion),
					source: librarySource(creation.uniqueId)
				})
			});
			if (response.ok) check = await response.json();
		} catch {
			// Whoever reviews it will notice
		}
	}
	const checked = untrack(() => (account ? checkQuiz() : undefined));

	/** Someone may send a newer version of their own, but not the same or somebody else's */
	let copyOf = $derived(
		check.inLibrary &&
			(check.inLibrary.all ||
				check.inLibrary.fuiz.generated ||
				check.inLibrary.fuiz.author.trim().toLowerCase() !== author.trim().toLowerCase())
			? check.inLibrary.fuiz
			: undefined
	);

	/** Nothing in the form would change that */
	let isCopy = $derived(copyOf && (check.inLibrary?.all || copyOf.generated));

	let copy = $derived(
		copyOf && {
			title: copyOf.title,
			author: copyOf.author,
			slidesCount: copyOf.slides_count,
			language: copyOf.language,
			image: copyOf.thumbnail ?? undefined,
			href: resolve(localizeHref(`/library/public/${copyOf.id}`)),
			label: m.show_quiz()
		}
	);

	/** Why it can't be published as it is, and where to go about it */
	let blocked = $derived(
		copy
			? { messages: [m.library_has_same()], quiz: copy }
			: lintMessage && { messages: lintMessage, fix }
	);

	let title = $state(untrack(() => creation.config.title));
	/** It goes by the name every new quiz starts with, so the form asks for one */
	const nameless = untrack(() => isUntitled(title));
	if (nameless) title = '';

	/** The quiz takes the name as well */
	async function saveTitle() {
		if (isUntitled(title)) return;
		try {
			const db = await loadDatabase();
			// As it is now, in case it was changed in another tab
			const stored = await getCreation(id, db);
			if (!stored || stored.config.title === title.trim()) return;
			await updateCreation(
				id,
				{
					...stored,
					versionId: stored.versionId + 1,
					lastEdited: Date.now(),
					config: { ...stored.config, title: title.trim() }
				},
				db
			);
		} catch (error) {
			console.error('Failed to save the title:', error);
		}
	}

	untrack(() => {
		// The name of an account signed in before goes with it; a typed one stays
		if (account && (!author || author === accountName)) author = accountName = account.name;
	});

	$effect(() => {
		if (prUrl) draft.forget();
		else draft.keepFields({ author, language: lang, subjects, grades, agreed, accountName });
	});

	let loginUrl = $derived(
		`${resolve('/api/git/login')}?provider=gitlab&return=${encodeURIComponent(page.url.pathname + page.url.search)}`
	);

	let prUrl = $state<string>();

	let publishError = $state<string>();
	/** The sign-in ran out while the form was filled in */
	let signedOut = $state(false);

	let publishingState = $state<PublishingState | null>(null);

	/** True from the moment the form is submitted until the publish ends either way. */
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

		await checked;
		if (blocked || check.waiting) {
			publishing = false;
			return;
		}

		const fuiz: FullOnlineFuiz = {
			author: author.trim(),
			subjects,
			grades,
			language: lang,
			config: { ...creation.config, title: title.trim() },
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
				notePublished(creation.uniqueId);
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
	{#snippet bar()}
		<Crumbs
			parent={title.trim() || m.untitled()}
			href={resolve(localizeHref(`/quiz/${id}/edit`))}
			title={m.publish()}
			heading={!prUrl && account !== undefined && !check.waiting && !isCopy}
		/>
	{/snippet}
	<section class="page">
		{#if prUrl}
			<PublishSubmitted {prUrl} {title} />
		{:else if !account}
			<PublishLoginRequired
				gitLoginUrl={loginUrl}
				title={creation.config.title}
				slidesCount={creation.config.slides.length}
				{cover}
				{others}
			/>
		{:else if check.waiting}
			<PublishStopped
				heading={m.already_sent()}
				text={m.publish_waiting()}
				quiz={{
					title,
					slidesCount: creation.config.slides.length,
					image: cover?.Image.Base64.data,
					href: check.waiting,
					label: m.view_on_gitlab()
				}}
			/>
		{:else if isCopy && copy}
			<PublishStopped
				heading={m.cannot_publish()}
				text={m.library_has_same()}
				quiz={copy}
			/>
		{:else}
			<PublishForm
				bind:title
				{nameless}
				onTitled={saveTitle}
				slidesCount={creation.config.slides.length}
				{images}
				bind:cover={() => cover, (picked) => {
					chosenCover = picked;
					draft.keepCover(picked ?? null, images);
				}}
				{guess}
				{blocked}
				{publishError}
				fix={signedOut ? { label: m.connect_gitlab(), href: loginUrl } : undefined}
				{progress}
				bind:author
				bind:lang
				bind:subjects
				bind:grades
				bind:agreed
				onSubmit={publish}
			/>
		{/if}
	</section>
</TypicalPage>

<style>
	.page {
		padding-block: 0.6em 2em;
	}
</style>
