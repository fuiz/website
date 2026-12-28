<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { embedLinkedMedia } from '$lib/clientOnly';
	import TextBar from '$lib/game/TextBar.svelte';
	import { namedGrades } from '$lib/gradeLabels';
	import PageHead from '$lib/layout/PageHead.svelte';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import { licenseUrl } from '$lib/licenses';
	import { fitTransparent } from '$lib/media/fitTransparent';
	import { getImageInfo } from '$lib/media/imageInfo';
	import MediaFallback from '$lib/media/MediaFallback.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime';
	import AnswersPreview from '$lib/question-types/preview/AnswersPreview.svelte';
	import { addCreation, generateUuid, loadDatabase } from '$lib/storage';
	import { subjectLabel } from '$lib/subjectStyle';
	import { getMedia, getTitle, type Source } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import FuizIcon from '~icons/custom/icon';
	import ArrowBack from '~icons/material-symbols/arrow-back';
	import AutoAwesome from '~icons/material-symbols/auto-awesome-outline';
	import Community from '~icons/material-symbols/diversity-1';
	import LanguageIcon from '~icons/material-symbols/language';
	import LicenseIcon from '~icons/material-symbols/license-outline';
	import PersonIcon from '~icons/material-symbols/person-outline';
	import QuizIcon from '~icons/material-symbols/quiz-outline';
	import VisibilityOff from '~icons/material-symbols/visibility-off-outline';
	import Visibility from '~icons/material-symbols/visibility-outline';

	let { data } = $props();

	let fuiz = $derived(data.fuiz);

	/** Image files on Wikimedia Commons are credits for one picture, not what the fuiz is based on */
	const isImageCredit = (url: string | undefined) =>
		!!url && /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(url);

	const basedOnOf = (sources: Source[]) => sources.filter((source) => !isImageCredit(source.url));

	/** Placeholder cards while the questions load, enough to fill the first screen */
	let placeholders = $derived(Math.min(fuiz.slides_count, 8));

	/** "File:Jupiter_OPAL_2024.png" reads as "Jupiter OPAL 2024" */
	const fileName = (title: string) =>
		title
			.replace(/^File:/, '')
			.replace(/\.[a-z0-9]{2,4}$/i, '')
			.replaceAll('_', ' ');

	/** Commons credits sometimes start with a "Credit:" of their own */
	const creditName = (author: string) => author.replace(/^Credits?:\s*/i, '');

	let languageName = $derived(
		new Intl.DisplayNames([getLocale()], { type: 'language' }).of(fuiz.language)
	);

	let showAnswers = $state(false);

	let libraryHref = $derived(resolve(localizeHref('/library')));

	/** Whether this page was opened from the library listing, within the app */
	let fromLibrary = $state(false);
	afterNavigate(({ from }) => {
		fromLibrary = from?.route.id === '/[[locale]]/library';
	});

	/** Coming from the library, go back in history so it reopens where it was scrolled to */
	function backToLibrary(event: MouseEvent) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
		if (fromLibrary) {
			event.preventDefault();
			history.back();
		}
	}

	async function addToCollection(): Promise<number> {
		const db = await loadDatabase();
		const id = await addCreation(
			{
				lastEdited: Date.now(),
				uniqueId: generateUuid(),
				versionId: 0,
				config: await embedLinkedMedia((await data.details).config)
			},
			db
		);

		return id;
	}

	/** Whether a copy is being made, which takes a moment when there are many images */
	let copying = $state(false);
	let copyFailed = $state(false);

	/** Copies the quiz to this device, then opens it to be edited or hosted. */
	async function copyThen(open: 'edit' | 'host') {
		copying = true;
		copyFailed = false;
		try {
			const id = await addToCollection();
			await goto(resolve(localizeHref(`/quiz/${id}/${open}`)));
		} catch (error) {
			console.error('Failed to save the quiz', error);
			copyFailed = true;
		}
		copying = false;
	}
</script>

{#snippet licenseName(name: string)}
	{@const url = licenseUrl(name)}
	{#if url}
		<a href={url} target="_blank" rel="license external noopener">{name}</a>
	{:else}
		{name}
	{/if}
{/snippet}

{#snippet credit(name: string, source: Source)}
	<li>
		<span class="credit-title" title={name}>
			{#if source.url}
				<a href={source.url} target="_blank" rel="external nofollow noopener">{name}</a>
			{:else}
				{name}
			{/if}
		</span>
		{#if source.author || source.license}
			<span class="credit-meta">
				{#if source.author && source.author !== source.title}
					<span class="credit-author" title={creditName(source.author)}
						>{creditName(source.author)}</span
					>
				{/if}
				{#if source.license}
					<span class="chip">{@render licenseName(source.license)}</span>
				{/if}
			</span>
		{/if}
	</li>
{/snippet}

{#snippet pills(license: string | undefined)}
{#if license || !fuiz.generated}
	<div class="pills">
		{#if license}
			{@const url = licenseUrl(license)}
			{#if url}
				<a
					class="pill"
					href={url}
					target="_blank"
					rel="license external noopener"
					title={m.license()}
				>
					<LicenseIcon height="1.1em" width="1.1em" />
					{license}
				</a>
			{:else}
				<span class="pill" title={m.license()}>
					<LicenseIcon height="1.1em" width="1.1em" />
					{license}
				</span>
			{/if}
		{/if}
		{#if !fuiz.generated}
			<span class="pill community" title={m.community_fuiz_desc()}>
				<Community height="1.1em" width="1.1em" />
				{m.community()}
			</span>
		{/if}
	</div>
{/if}
{/snippet}

<PageHead
	title={`${fuiz.title} | Fuiz`}
	description={m.library_fuiz_desc({ slides: fuiz.slides_count, author: fuiz.author })}
	canonicalPath={`/library/public/${fuiz.id}`}
/>

<TypicalPage>
	<div id="page">
		<nav class="crumbs">
			<a href={libraryHref} onclick={backToLibrary}>
				<ArrowBack height="1.1em" width="1.1em" />
				{m.library()}
			</a>
		</nav>
		<div id="start-pane">
			<div class="hero">
				<div class="image-container">
					{#if fuiz.thumbnail}
						<img src={fuiz.thumbnail} alt={fuiz.thumbnail_alt} use:fitTransparent />
					{:else}
						<MediaFallback />
					{/if}
				</div>
				<div class="info">
					<h1 class="title" dir="auto">{fuiz.title}</h1>
					<ul class="meta">
						<li title={m.author()}>
							{#if fuiz.generated}
								<FuizIcon height="1.15em" width="1.15em" />
							{:else}
								<PersonIcon height="1.15em" width="1.15em" />
							{/if}
							{fuiz.author}
						</li>
						<li title={m.language()}>
							<LanguageIcon height="1.15em" width="1.15em" />
							{languageName}
						</li>
						<li>
							<QuizIcon height="1.15em" width="1.15em" />
							{m.slides_count({ count: fuiz.slides_count })}
						</li>
					</ul>
					{#if fuiz.subjects.length || fuiz.grades.length}
						<ul class="tags">
							{#each [...fuiz.subjects.map(subjectLabel), ...namedGrades(fuiz.grades)] as tag (tag)}
								<li>{tag}</li>
							{/each}
						</ul>
					{/if}
					{#await data.details then { sources }}
						{@const basedOn = basedOnOf(sources)}
						{#if basedOn.length}
							<div class="based-on">
								<SectionLabel>{m.based_on()}</SectionLabel>
								<ul>
									{#each basedOn as source, index (index)}
										<li>
											{#if source.url}
												<a href={source.url} target="_blank" rel="external nofollow noopener"
													>{source.title}</a
												>
											{:else}
												{source.title}
											{/if}
											{#if source.author && source.author !== source.title}
												<span class="muted">{source.author}</span>
											{/if}
										</li>
									{/each}
								</ul>
								{#if sources.length > basedOn.length}
									<a class="all-credits" href="#sources-heading">
										{m.all_credits({ count: sources.length })}
									</a>
								{/if}
							</div>
						{/if}
					{/await}
					{#await data.details}
						{@render pills(fuiz.license ?? undefined)}
					{:then { license }}
						{@render pills(license)}
					{:catch}
						{@render pills(fuiz.license ?? undefined)}
					{/await}
				</div>
				<div class="actions">
					<FancyButton onclick={() => copyThen('edit')} disabled={copying}>
						<div class="cta-label">{m.import_fuiz()}</div>
					</FancyButton>
					<FancyButton onclick={() => copyThen('host')} disabled={copying} palette={1}>
						<div class="cta-label">{m.host()}</div>
					</FancyButton>
					{#if copyFailed}
						<p class="copy-failed" role="alert">{m.quiz_not_saved()}</p>
					{/if}
				</div>
			</div>
		</div>
		<div class="slides-pane">
			<div class="slides-toolbar">
				<h2 class="questions-heading">
					{m.questions_title()} <span class="count">({fuiz.slides_count})</span>
				</h2>
				<button
					type="button"
					class="reveal-toggle"
					onclick={() => (showAnswers = !showAnswers)}
				>
					{#if showAnswers}
						<VisibilityOff height="1.1em" width="1.1em" />
					{:else}
						<Visibility height="1.1em" width="1.1em" />
					{/if}
					{showAnswers ? m.hide_answers() : m.show_answers()}
				</button>
			</div>
			{#await data.details}
				<div class="slides-grid" aria-busy="true">
					{#each { length: placeholders }, index (index)}
						<div class="slide-placeholder"></div>
					{/each}
				</div>
			{:then { config, sources }}
				{@const basedOn = basedOnOf(sources)}
				{@const imageCredits = sources.filter((source) => isImageCredit(source.url))}
				<div class="slides-grid">
					{#each config.slides as slide, index (index)}
						{@const title = getTitle(slide)}
						{@const media = getMedia(slide)}
						<Card padding="0" class="slide-card">
							<div class="slide-title">
								<TextBar text={title} />
							</div>
							<div class="slide-media">
								{#if media}
									{@const info = getImageInfo(media)}
									{#if info}
										<img class="media-img" src={info.src} alt={info.alt} loading="lazy" />
									{/if}
								{/if}
							</div>

							<AnswersPreview {slide} {showAnswers} />
						</Card>
					{/each}
				</div>
				{#if sources.length}
					<section class="sources" aria-labelledby="sources-heading">
						<h2 id="sources-heading">{m.sources()}</h2>
						{#if fuiz.generated}
							<p class="note">
								<AutoAwesome height="1.1em" width="1.1em" />
								<span>{m.generated_fuiz_desc()}</span>
							</p>
						{/if}
						{#if basedOn.length}
							<SectionLabel as="h3">{m.adapted_from()}</SectionLabel>
							<ul class="credits">
								{#each basedOn as source, index (index)}
									{@render credit(source.title, source)}
								{/each}
							</ul>
						{/if}
						{#if imageCredits.length}
							<SectionLabel as="h3">{m.image_credits()}</SectionLabel>
							<ul class="credits images">
								{#each imageCredits as source, index (index)}
									{@render credit(fileName(source.title), source)}
								{/each}
							</ul>
						{/if}
					</section>
				{/if}
			{:catch}
				<p class="load-failed">{m.cannot_connect()}</p>
			{/await}
		</div>
	</div>
</TypicalPage>

<style>
	/* the card lays out the picture beside the details; stacked on narrow screens */
	/* picture, details and actions; the details always keep room to read */
	.hero {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: min(15em, 30%) minmax(0, 1fr) 13em;
		grid-template-areas: 'image info actions';
		gap: 1.5em;
		align-items: start;
	}

	/* The library tile that was opened glides into these; see the library's layout */
	.image-container {
		view-transition-name: fuiz-cover;
		grid-area: image;
		aspect-ratio: 1;
		display: flex;
		overflow: hidden;
		border-radius: 0.8em;
		background: var(--surface-container);
	}

	.image-container img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.info {
		grid-area: info;
	}

	.actions {
		grid-area: actions;
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.copy-failed {
		margin: 0;
		color: var(--danger);
	}

	/* not enough width for three columns: the buttons go under the details */
	@media (max-width: 64em) {
		.hero {
			grid-template-columns: min(13em, 35%) minmax(0, 1fr);
			grid-template-areas:
				'image info'
				'image actions';
			row-gap: 1em;
		}

		.actions {
			flex-direction: row;
			flex-wrap: wrap;
		}

		.actions > :global(*) {
			flex: 1 1 9em;
			max-width: 14em;
		}
	}

	@media (max-width: 40em) {
		.hero {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'image' 'info' 'actions';
			gap: 1em;
		}

		.image-container {
			aspect-ratio: 16 / 9;
		}

		.actions > :global(*) {
			max-width: none;
		}
	}

	#start-pane {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5em;
		width: 100%;
	}

	.info {
		flex: 1;
		min-width: 0;
		padding: 0.2em 0 0;
		display: flex;
		flex-direction: column;
		gap: 0.8em;
	}

	.title {
		view-transition-name: fuiz-title;
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.3em;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.meta,
	.tags {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-wrap: wrap;
	}

	.meta {
		gap: 0.3em 1.1em;
		font-size: 0.95em;
		opacity: 0.85;
	}

	.meta li {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
	}

	.tags {
		gap: 0.35em;
	}

	.tags li {
		padding: 0.1em 0.6em;
		border-radius: 999px;
		background: color-mix(in srgb, var(--on-surface) 9%, transparent);
		font-size: 0.8em;
	}

	.based-on {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		padding-top: 0.8em;
		border-top: 1px solid color-mix(in srgb, var(--on-surface) 15%, transparent);
		font-size: 0.9em;
	}

	.based-on ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		overflow-wrap: anywhere;
	}

	.based-on li {
		display: flex;
		flex-direction: column;
		line-height: 1.3;
	}

	.based-on a {
		font-weight: 600;
	}

	.muted {
		font-size: 0.85em;
		opacity: 0.65;
	}

	.based-on .all-credits {
		font-size: 0.85em;
		font-weight: 400;
		opacity: 0.8;
	}

	/* links read as links on hover, so a list of credits isn't a wall of underlines */
	.info a,
	.sources a {
		color: inherit;
		text-decoration: none;
		text-underline-offset: 0.15em;
	}

	.info a:where(:hover, :focus-visible),
	.sources a:where(:hover, :focus-visible) {
		text-decoration: underline;
	}

	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4em;
	}

	.info .pill {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.2em 0.65em;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--on-surface) 22%, transparent);
		font-size: 0.8em;
		font-weight: 600;
		line-height: 1.4;
		text-decoration: none;
		white-space: nowrap;
	}

	.info .pill.community {
		border-color: transparent;
		background: var(--primary);
		color: var(--on-primary);
	}

	.info a.pill:hover {
		border-color: var(--primary);
	}

	.sources {
		margin-top: 1.5em;
		font-size: 0.9em;
		line-height: 1.4;
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.sources h2 {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.2em;
	}

	.note {
		margin: 0;
		display: flex;
		align-items: flex-start;
		gap: 0.4em;
		font-size: 0.9em;
		opacity: 0.75;
	}

	.note :global(svg) {
		flex-shrink: 0;
		margin-top: 0.1em;
	}

	.credits {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.35em 1.2em;
	}

	.credits.images {
		grid-template-columns: repeat(auto-fill, minmax(min(24ch, 100%), 1fr));
	}

	.credits li {
		display: flex;
		flex-direction: column;
		gap: 0.1em;
		min-width: 0;
		padding: 0.45em 0.6em;
		border-radius: 0.5em;
		background: var(--surface-container);
	}

	.credit-title,
	.credit-author {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.credit-title {
		font-weight: 600;
	}

	.credit-meta {
		display: flex;
		align-items: center;
		gap: 0.5em;
		min-width: 0;
		font-size: 0.85em;
	}

	.credit-author {
		opacity: 0.7;
		min-width: 0;
	}

	.chip {
		flex-shrink: 0;
		padding: 0 0.5em;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--on-surface) 22%, transparent);
		font-size: 0.9em;
		white-space: nowrap;
	}

	.chip a {
		text-decoration: none;
	}

	.slides-pane {
		display: flex;
		flex-direction: column;
		gap: 0.5em;
		width: 100%;
	}

	.slides-toolbar {
		flex-wrap: wrap;
		display: flex;
		align-items: center;
		gap: 0 0.4em;
		justify-content: space-between;
	}

	/* a quiet text button: the heading row stays uncluttered */
	.reveal-toggle {
		font: inherit;
		background: none;
		color: inherit;
		border: none;
		border-radius: 0.5em;
		padding: 0.35em 0.6em;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
		opacity: 0.8;
		white-space: nowrap;
		margin-inline: auto -0.6em;
		transition:
			background 120ms ease-out,
			opacity 120ms ease-out;
	}

	.reveal-toggle:where(:hover, :focus-visible) {
		background: var(--hover);
		opacity: 1;
		outline: none;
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
			background 120ms ease-out,
			opacity 120ms ease-out;
	}

	.crumbs a:where(:hover, :focus-visible) {
		background: var(--hover);
		opacity: 1;
		outline: none;
	}

	.questions-heading {
		margin: 0;
		font-family: var(--alternative-font);
		font-size: 1.2em;
	}

	.questions-heading .count {
		opacity: 0.6;
		font-weight: 400;
	}

	.slides-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(22ch, 100%), 1fr));
		gap: 0.5em;
	}

	.slides-grid :global(.slide-card) {
		min-height: 16em;
	}

	/* Where a question card will be, while the questions load */
	.slide-placeholder {
		min-height: 16em;
		border-radius: var(--card-radius, 0.7em);
		background: var(--surface-container);
		animation: placeholder-pulse 1.4s ease-in-out infinite alternate;
	}

	@keyframes placeholder-pulse {
		to {
			opacity: 0.5;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.slide-placeholder {
			animation: none;
		}
	}

	.load-failed {
		margin: 2em 0;
		text-align: center;
		opacity: 0.7;
	}

	/* Without a single picture in the quiz, nothing needs the height. */
	.slides-grid:not(:has(:global(.media-img))) :global(.slide-card) {
		min-height: 0;
	}

	/* One card per row on a phone: without a picture, only as tall as its text */
	@media (max-width: 27em) {
		.slides-grid :global(.slide-card:not(:has(.media-img))),
		.slide-placeholder {
			min-height: 0;
		}

		.slide-placeholder {
			height: 9em;
		}
	}

	.slide-title {
		font-size: 0.7em;
		flex-shrink: 0;
	}

	.slide-media {
		flex: 1;
		min-height: 0;
		margin: 0.4em;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.media-img {
		max-width: 100%;
		max-height: 100%;
		width: auto;
		height: auto;
		border-radius: 0.4em;
	}

	.cta-label {
		font-family: var(--alternative-font);
	}

	#page {
		display: flex;
		flex-direction: column;
		gap: 1em;
		max-width: 110ch;
		margin: 0 auto;
		padding: 1em 0.6em 2em;
		box-sizing: border-box;
	}
</style>
