<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LibraryQuiz, PublishCheck } from '$lib/client';
	import { guessLanguage, startingLanguage } from '$lib/language/guessLanguage';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import { isUntitled, librarySource, notePublished } from '$lib/library/toPublish';
	import Crumbs from '$lib/navigation/Crumbs.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime.js';
	import { lintProblemMessages, onlyProblemSlide } from '$lib/question-types/common/lintMessages';
	import { addIds } from '$lib/quiz/ids';
	import { questionTexts } from '$lib/quiz/questionTexts';
	import { urlifyBase64 } from '$lib/quiz/writeFuiz';
	import { type ExportedFuiz, getCreation, loadDatabase, updateCreation } from '$lib/storage';
	import { type Base64Media, getMedia } from '$lib/types';
	import { publishDraft } from './draft';
	import PublishForm from './PublishForm.svelte';
	import PublishLoginRequired from './PublishLoginRequired.svelte';
	import PublishStopped from './PublishStopped.svelte';
	import PublishSubmitted from './PublishSubmitted.svelte';
	import { type PublishingStep, Refused, sendQuiz } from './send';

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

	const guess = untrack(() =>
		guessLanguage([creation.config.title, ...questionTexts(creation.config).flat()])
	);

	const draft = untrack(() => publishDraft(id));
	const kept = draft.fields();

	let author = $state(kept?.author ?? '');
	let subjects = $state<string[]>(kept?.subjects ?? []);
	let grades = $state<string[]>(kept?.grades ?? []);
	let lang = $state<string>(kept?.language ?? startingLanguage(guess, getLocale()));
	let agreed = $state(kept?.agreed ?? false);
	let accountName = $state(kept?.accountName);

	let check = $state<PublishCheck>({ in_library: null, waiting: null });

	/** Asked once the page opens, so that nobody fills in the form for nothing */
	async function checkQuiz() {
		try {
			const response = await fetch('/api/library/publish-check', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: creation.config.title,
					slides: urlifyBase64(creation.config)[0].slides,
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
		check.in_library &&
			(check.in_library.all ||
				check.in_library.quiz.generated ||
				check.in_library.quiz.author.trim().toLowerCase() !== author.trim().toLowerCase())
			? check.in_library.quiz
			: undefined
	);

	/** Nothing in the form would change that */
	let isCopy = $derived(copyOf && (check.in_library?.all || copyOf.generated));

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
		`${resolve('/api/git/login')}?return=${encodeURIComponent(page.url.pathname + page.url.search)}`
	);

	let prUrl = $state<string>();

	let publishError = $state<string>();
	/** The sign-in ran out while the form was filled in */
	let signedOut = $state(false);

	let step = $state<PublishingStep>();

	/** True from the moment the form is submitted until the publish ends either way. */
	let publishing = $state(false);

	const steps: { step: PublishingStep; label: () => string }[] = [
		{ step: 'keywords', label: m.publishing_keywords },
		{ step: 'fork', label: m.publishing_fork },
		{ step: 'branch', label: m.publishing_branch },
		{ step: 'files', label: m.publishing_files },
		{ step: 'merge-request', label: m.publishing_merge_request }
	];

	/**
	 * What the publish button shows while it works: how many steps are behind
	 * it, or nothing to count yet while the quiz is still being sent.
	 */
	let progress = $derived.by(() => {
		if (!publishing) return undefined;
		const index = steps.findIndex((known) => known.step === step);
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

		const first = images[0]?.Image.Base64.data;
		// The first picture is the cover without saying so, but none has to be said
		const isFirst = cover === null ? !first : cover?.Image.Base64.data === first;

		try {
			prUrl = await sendQuiz(
				{
					author: author.trim(),
					subjects,
					grades,
					language: lang,
					config: { ...creation.config, title: title.trim() },
					...(isFirst ? {} : { cover })
				},
				(started) => {
					step = started;
				}
			);
			notePublished(creation.uniqueId);
		} catch (error) {
			const refusal = error instanceof Refused ? error.message : undefined;
			publishError = publishProblem(refusal);
			signedOut = refusal === 'git_auth_required';
			console.error('Failed to publish', error);
		} finally {
			publishing = false;
			step = undefined;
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
