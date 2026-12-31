<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page } from '$app/state';
	import { moveItems } from '$lib/animation/moveItems.svelte';
	import { localizedLanguageName, matchesLanguage } from '$lib/contentLanguages';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import LoadingCircle from '$lib/feedback/LoadingCircle.svelte';
	import { GRADE_ORDER, gradeLabel } from '$lib/gradeLabels';
	import { mayHaveQuizzes } from '$lib/landing/ownQuizzes';
	import TypicalPage from '$lib/layout/TypicalPage.svelte';
	import {
		isBrowsing,
		type LibraryQuery,
		type LibraryRow,
		libraryQueryString,
		MAX_OFFSET,
		MAX_TERM_LENGTH,
		searchTerm
	} from '$lib/libraryQuery';
	import TitleLink from '$lib/navigation/TitleLink.svelte';
	import { formatNumber } from '$lib/numbers';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale, localizeHref } from '$lib/paraglide/runtime';
	import { subjectIcon, subjectLabel, subjectsByLabel } from '$lib/subjectStyle';
	import { noteSuggestion, quizzesToPublish } from '$lib/toPublish';
	import type { Creation, PublishedFuiz } from '$lib/types';
	import Card from '$lib/ui/Card.svelte';
	import OverflowMenu, { type OverflowItem } from '$lib/ui/OverflowMenu.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import SelectOption from '$lib/ui/SelectOption.svelte';
	import SelectSearch from '$lib/ui/SelectSearch.svelte';
	import Textfield from '$lib/ui/Textfield.svelte';
	import { debounce } from '$lib/util';
	import GhostIcon from '~icons/custom/ghost';
	import Check from '~icons/ui/check';
	import ChevronRight from '~icons/ui/chevron-right';
	import Close from '~icons/ui/close';
	import Community from '~icons/ui/community';
	import Publish from '~icons/ui/paper-plane';
	import Search from '~icons/ui/search';
	import FilterMenu from './FilterMenu.svelte';
	import OnlinePublised from './OnlinePublised.svelte';

	let {
		query,
		availableLanguages,
		rows,
		results,
		total,
		close = false,
		failed = false
	}: {
		query: LibraryQuery;
		availableLanguages: string[];
		/** Rows by subject when browsing, otherwise null and the results are a grid */
		rows: LibraryRow[] | null;
		results: PublishedFuiz[];
		total: number;
		/** Nothing matched as typed, so these only come close */
		close?: boolean;
		/** The library couldn't be reached */
		failed?: boolean;
	} = $props();

	/** The visitor's own quizzes that could be published */
	let own = $state.raw<Creation[]>();
	/** Until those are known, whoever had one the last time is shown the button */
	const awaiting = $derived(page.data.showPublish && own === undefined);

	onMount(async () => {
		if (!page.data.showPublish) return;
		try {
			if (await mayHaveQuizzes()) {
				const { getLocalCreations, loadLocalOnly } = await import('$lib/storage');
				own = quizzesToPublish(await getLocalCreations(await loadLocalOnly(), [], 0));
			}
		} catch (error) {
			console.error('Failed to read the quizzes', error);
		}
		own ??= [];
		noteSuggestion(own.length > 0);
	});

	/** More than these are easier to look through on their own page */
	const MOST_LISTED = 6;
	const ownItems = $derived.by((): OverflowItem[] => {
		const items = (own ?? []).slice(0, MOST_LISTED).map(({ id, title, slidesCount }) => ({
			label: title,
			hint: m.slides_count({ count: slidesCount }),
			onclick: () => goto(resolve(localizeHref(`/publish?id=${id}`)))
		}));
		if ((own?.length ?? 0) <= MOST_LISTED) return items;
		return [
			...items,
			{
				label: m.see_all({ count: formatNumber(own?.length ?? 0) }),
				onclick: () => goto(resolve(localizeHref('/create')))
			}
		];
	});

	const locale = getLocale();
	const libraryPath = resolve(localizeHref('/library'));
	const queryString = (next: LibraryQuery) => libraryQueryString(next, locale, availableLanguages);

	/** What was last asked for, ahead of `query` while its results load: a second filter
	    picked in the meantime adds to the first, and shows as picked at once */
	let wanted = $derived(query);

	/** The library URL for the current query with some of it changed */
	const hrefWith = (change: Partial<LibraryQuery>) =>
		`${libraryPath}${queryString({ ...wanted, term, ...change })}`;

	function navigate(change: Partial<LibraryQuery>, replaceState = false) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the path is resolved above
		const going = goto(hrefWith(change), { replaceState, keepFocus: true, noScroll: true });
		sentTerm = searchTerm(term);
		wanted = { ...wanted, term, ...change };
		return going;
	}

	// What is typed in the search box. The URL follows it after a pause, and it
	// follows the URL when that changes some other way (back, a link).
	let term = $state(untrack(() => query.term));
	let sentTerm = untrack(() => query.term);
	$effect(() => {
		const fromUrl = query.term;
		if (fromUrl !== sentTerm) {
			sentTerm = fromUrl;
			term = fromUrl;
		}
	});
	/** Halfway a word in Chinese or Japanese, where what is in the box isn't what is meant yet */
	let composing = $state(false);
	/** Korean is right from the first letter, and Android composes every word in any language. */
	function compose({ data }: CompositionEvent) {
		composing = !/Android/i.test(navigator.userAgent) && !/\p{Script=Hangul}/u.test(data);
	}
	const sendTerm = debounce(() => {
		// Someone who types and then opens a fuiz right away isn't pulled back here
		const leaving = navigating.to && navigating.to.url.pathname !== navigating.from?.url.pathname;
		if (left || leaving || composing || searchTerm(term) === sentTerm) return;
		navigate({}, true);
	}, 400);
	let left = false;
	onDestroy(() => {
		left = true;
	});
	$effect(() => {
		if (!composing && searchTerm(term) !== sentTerm) untrack(sendTerm);
	});

	// Loading from the first keystroke, while the search waits for a pause in typing, until
	// the results for what is typed arrive
	let loading = $derived(
		(!composing && searchTerm(term) !== query.term) ||
			(navigating.to !== null && navigating.to.url.pathname === navigating.from?.url.pathname)
	);

	function clearFilters(event: MouseEvent) {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
		event.preventDefault();
		term = '';
		navigate({ subjects: [], grades: [], community: false });
		// the link goes away with the filters; without this the keyboard starts over at the top
		document.getElementById('search')?.focus({ preventScroll: true });
	}

	let retrying = $state(false);
	async function retry() {
		retrying = true;
		await invalidateAll();
		retrying = false;
	}

	/** Fuizzes from "load more", after the first page */
	let more = $state<PublishedFuiz[]>([]);
	let loadingMore = $state(false);
	let moreFailed = $state(false);
	let grid = $state<HTMLElement>();
	/** Changes with every new set of results, so a late "load more" answer for an old one is dropped */
	let generation = 0;
	/** The results `more` follows on from. Compared rather than reset on every run, so
	    the first run, on mount, leaves alone what `restore` has put back. */
	let moreFollows = untrack(() => results);
	$effect(() => {
		if (results === moreFollows) return;
		moreFollows = results;
		generation++;
		more = [];
		loadingMore = false;
		moreFailed = false;
	});

	/**
	 * For the page's snapshot, so going back from a fuiz keeps what "load more" fetched.
	 * SvelteKit restores the scroll before the snapshot, when the page is still only the
	 * first page of results long, so the scroll is put back again once they are in.
	 */
	export function capture(): Saved {
		const focused = document.activeElement?.closest<HTMLElement>('[data-fuiz]');
		return {
			more: $state.snapshot(more),
			scrollY: window.scrollY,
			opened: focused ? tiles().indexOf(focused) : -1
		};
	}
	export async function restore(saved: Saved) {
		if (saved.more.length) {
			motion.skipNext();
			more = saved.more;
			await tick();
			window.scrollTo(window.scrollX, saved.scrollY);
		}
		// The keyboard goes on from the fuiz that was opened, not from the top of the page
		tiles()[saved.opened]?.focus({ preventScroll: true });
	}
	type Saved = {
		more: PublishedFuiz[];
		scrollY: number;
		/** Which of the tiles had the focus, or -1 */
		opened: number;
	};
	const tiles = () => [...document.querySelectorAll<HTMLElement>('.results [data-fuiz]')];

	async function loadMore() {
		const offset = results.length + more.length;
		const current = generation;
		loadingMore = true;
		moreFailed = false;
		// the language is always given, since the endpoint's locale can differ from the page's
		const search = queryString(query);
		const shown = list.length;
		const extra = `lang=${encodeURIComponent(query.languages.join(',') || 'all')}&offset=${offset}`;
		const page: { results: PublishedFuiz[] } | undefined = await fetch(
			`${resolve(localizeHref('/library/search'))}${search ? `${search}&` : '?'}${extra}`
		)
			.then((res) => (res.ok ? res.json() : undefined))
			.catch(() => undefined);
		if (current !== generation) return;
		loadingMore = false;
		if (!page) {
			moreFailed = true;
			return;
		}
		more = [...more, ...page.results];
		// On to the first new one, as the button moves down or goes away
		await tick();
		grid?.querySelectorAll<HTMLElement>('a')[shown]?.focus({ preventScroll: true });
	}

	const toggle = <T>(list: T[], value: T) =>
		list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

	/** The filter's one value, or its name and how many are picked */
	const pillLabel = (name: string, picked: string[], show: (v: string) => string = (v) => v) =>
		picked.length === 0
			? name
			: picked.length === 1
				? show(picked[0])
				: `${name} · ${picked.length}`;

	/** Some languages write language names in lower case, but here one stands on its own */
	const languageName = (code: string) => {
		const [first, ...rest] = localizedLanguageName(code, locale);
		return first.toLocaleUpperCase(locale) + rest.join('');
	};

	let langQuery = $state('');
	let filteredLanguages = $derived(
		availableLanguages
			.filter((code) => matchesLanguage(langQuery, code, locale))
			.map((code) => ({ code, label: languageName(code) }))
			.sort((a, b) => a.label.localeCompare(b.label, locale))
	);

	let filtered = $derived(!isBrowsing({ ...wanted, term }));
	/** Tiles name their language unless every result is in the same one */
	let showLanguage = $derived(query.languages.length !== 1);
	/** Each once: a fuiz published in the meantime pushes others onto the next page as well */
	let list = $derived([
		...new Map([...results, ...more].map((fuiz) => [fuiz.storage_id, fuiz])).values()
	]);
	const motion = moveItems(
		() => list,
		() => grid
	);

	let hasMore = $derived(
		results.length + more.length < total && results.length + more.length <= MAX_OFFSET
	);

	/** What was typed can be in a script that runs the other way than the text around it */
	const isolated = (text: string) => `\u2068${text}\u2069`;

	/** Said by screen readers whenever the results change */
	let announcement = $derived.by(() => {
		if (loading || failed || rows?.length) return '';
		if (!list.length) return m.no_quizzes_found();
		const count = m.results_shown_of_total({
			shown: formatNumber(list.length),
			total: formatNumber(total)
		});
		return close ? `${m.close_matches({ query: isolated(query.term) })} ${count}` : count;
	});
</script>

{#snippet rowHeading(row: LibraryRow)}
	{const Icon = $derived(subjectIcon(row.subject ?? undefined))}
	<h2>
		<span class="row-icon">
			{#if row.subject}
				<Icon height="1em" width="1em" />
			{:else}
				<Community height="1em" width="1em" />
			{/if}
		</span>
		{row.subject ? subjectLabel(row.subject) : m.community()}
	</h2>
{/snippet}

{#snippet seeAll(row: LibraryRow)}
	<Card
		class="see-all"
		href={hrefWith(row.subject ? { subjects: [row.subject] } : { community: true })}
	>
		<span class="see-all-arrow"><ChevronRight height="1.6em" width="1.6em" /></span>
		<span class="see-all-label">{m.see_all({ count: formatNumber(row.total) })}</span>
		<span class="see-all-name">{row.subject ? subjectLabel(row.subject) : m.community()}</span>
	</Card>
{/snippet}

{#snippet publishOwn()}
	{#if awaiting || own?.length}
		<div class={['publish-own', { awaiting }]}>
			<OverflowMenu id="publish-own" label={m.publish_a_quiz()} items={ownItems}>
				{#snippet trigger()}
					<QuietButton popovertarget="publish-own">
						<Publish height="1.1em" width="1.1em" aria-hidden="true" />
						{m.publish_a_quiz()}
					</QuietButton>
				{/snippet}
			</OverflowMenu>
		</div>
	{/if}
{/snippet}

<TypicalPage>
	{#snippet bar()}
		<h1>{m.library()}<TitleLink href={resolve(localizeHref('/'))} /></h1>
		<search class="search">
			<form
				oncompositionupdate={compose}
				oncompositionend={() => (composing = false)}
				onsubmit={(event) => {
					event.preventDefault();
					sendTerm.flush();
					// puts a phone's keyboard away, so the results can be seen
					if (matchMedia('(pointer: coarse)').matches) document.getElementById('search')?.blur();
				}}
			>
				<Textfield
					id="search"
					required={false}
					disabled={false}
					bind:value={term}
					placeholder={m.search()}
					maxLength={MAX_TERM_LENGTH}
					inputmode="search"
				>
					{#snippet leading()}<Search height="1.1em" width="1.1em" aria-hidden="true" />{/snippet}
				</Textfield>
			</form>
		</search>
	{/snippet}
		<div class="filterbar">
			<FilterMenu
				id="filter-language"
				name={m.language()}
				label={wanted.languages.length
					? pillLabel(m.language(), wanted.languages, languageName)
					: m.all_languages()}
				active={wanted.languages.length > 0}
				options={filteredLanguages.map(({ code }) => code)}
				map={languageName}
				selected={wanted.languages}
				ontoggle={(code) => navigate({ languages: toggle(wanted.languages, code) })}
				onclose={() => (langQuery = '')}
			>
				{#snippet above()}
					{#if availableLanguages.length > 8}
						<SelectSearch
							bind:value={langQuery}
							onenter={() => {
								if (!filteredLanguages.length) return;
								const { code } = filteredLanguages[0];
								if (!wanted.languages.includes(code)) {
									navigate({ languages: [...wanted.languages, code] });
								}
								langQuery = '';
							}}
						/>
					{/if}
					{#if !langQuery}
						<SelectOption
							multiple
							selected={wanted.languages.length === 0}
							onclick={() => navigate({ languages: [] })}
						>
							{m.all_languages()}
						</SelectOption>
					{:else if !filteredLanguages.length}
						<div class="menu-empty">{m.no_language_matches({ query: langQuery })}</div>
					{/if}
				{/snippet}
			</FilterMenu>
			<FilterMenu
				id="filter-subject"
				name={m.subject()}
				label={pillLabel(m.subject(), wanted.subjects, subjectLabel)}
				active={wanted.subjects.length > 0}
				options={subjectsByLabel()}
				map={subjectLabel}
				selected={wanted.subjects}
				ontoggle={(subject) => navigate({ subjects: toggle(wanted.subjects, subject) })}
			/>
			<FilterMenu
				id="filter-grade"
				name={m.grade()}
				label={pillLabel(m.grade(), wanted.grades, gradeLabel)}
				active={wanted.grades.length > 0}
				options={GRADE_ORDER}
				map={gradeLabel}
				selected={wanted.grades}
				ontoggle={(grade) => navigate({ grades: toggle(wanted.grades, grade) })}
			/>
			<button
				type="button"
				class={['toggle text-box', { active: wanted.community }]}
				aria-pressed={wanted.community}
				title={m.community_fuiz_desc()}
				onclick={() => navigate({ community: !wanted.community })}
			>
				{#if wanted.community}
					<Check height="1.1em" width="1.1em" />
				{:else}
					<Community height="1.1em" width="1.1em" />
				{/if}
				{m.community()}
			</button>
			{#if filtered}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- hrefWith resolves the path -->
				<a
					class="clear"
					href={hrefWith({ term: '', subjects: [], grades: [], community: false })}
					onclick={clearFilters}
				>
					<Close height="1em" width="1em" />
					{m.clear_filters()}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
		</div>

	<div class="sr-only" role="status">{announcement}</div>
	<section class={['results', { loading }]} aria-busy={loading}>
		{#if failed}
			<div class="state">
				<div class="ghost" aria-hidden="true"><GhostIcon height="1em" width="1em" /></div>
				<p role="alert">{m.cannot_connect()}</p>
				<button type="button" class="load-more" disabled={retrying} onclick={retry}>
					{#if retrying}
						<span class="spinner"><LoadingCircle /></span>
					{:else}
						{m.retry()}
					{/if}
				</button>
			</div>
		{:else if rows}
			{#each rows as row (row.subject)}
				<section class="row-section">
					<div class="row-heading">
						{@render rowHeading(row)}
						{#if row.subject === null}{@render publishOwn()}{/if}
					</div>
					<div class="row">
						{#each row.fuizzes as fuiz (fuiz.storage_id)}
							<OnlinePublised data={fuiz} {showLanguage} subject={row.subject ? null : undefined} showCommunity={row.subject !== null} />
						{/each}
						{@render seeAll(row)}
					</div>
				</section>
			{:else}
				{@render empty()}
			{/each}
		{:else if list.length}
			{#if close}
				<div class="close-matches">
					<p>{m.close_matches({ query: isolated(query.term) })}</p>
					{#if query.languages.length > 0}
						{@render allLanguages()}
					{/if}
				</div>
			{/if}
			<div class="results-heading">
				{m.results_shown_of_total({ shown: formatNumber(list.length), total: formatNumber(total) })}
			</div>
			<div class="grid" bind:this={grid}>
				{#each list as fuiz (fuiz.storage_id)}
					<OnlinePublised
						data={fuiz}
						{showLanguage}
						subject={query.subjects.find((s) => fuiz.subjects.includes(s))}
					/>
				{/each}
			</div>
			{#if hasMore}
				<div class="more">
					{#if moreFailed}
						<p class="more-failed" role="alert">{m.cannot_connect()}</p>
					{/if}
					<button
						type="button"
						class="load-more"
						disabled={loadingMore}
						onclick={loadMore}
					>
						{#if loadingMore}
							<span class="spinner"><LoadingCircle /></span>
						{:else if moreFailed}
							{m.retry()}
						{:else}
							{m.load_more()}
						{/if}
					</button>
				</div>
			{/if}
		{:else}
			{@render empty()}
		{/if}
	</section>
</TypicalPage>

{#snippet empty()}
	<EmptyState
		icon={Search}
		title={m.no_quizzes_found()}
		detail={filtered || query.languages.length > 0 ? m.no_quizzes_found_detail() : undefined}
		heading="h2"
		quiet
		actions={query.languages.length > 0 ? allLanguages : undefined}
	/>
{/snippet}

{#snippet allLanguages()}
	<button type="button" class="load-more" onclick={() => navigate({ languages: [] })}>
		{m.search_all_languages()}
	</button>
{/snippet}

<style>
	.search {
		flex: 1 1 10em;
		max-width: 24em;
		margin-inline-start: auto;
	}

	@media (width <= 43.75rem) {
		.search {
			flex-basis: 100%;
			max-width: none;
		}
	}

	.filterbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em;
		margin-bottom: 1.2em;
	}

	/* A phone set to large text */
	@media (max-width: 19em) {
		.filterbar {
			font-size: 0.8em;
		}
	}

	.toggle,
	.clear {
		appearance: none;
		font: inherit;
		line-height: 1.26;
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		/* the filter buttons' own height and corners */
		padding: 0.35em 0.8em;
		cursor: pointer;
	}

	.toggle.active {
		border-color: var(--on-surface);
	}

	.clear {
		border: 2px solid transparent;
		border-radius: 0.65em;
		color: inherit;
		text-decoration: none;
		opacity: 0.8;
		transition: background-color var(--quick) var(--ease-out);
	}

	.clear:where(:hover, :focus-visible) {
		background: var(--hover);
	}

	.menu-empty {
		font-size: 0.85em;
		opacity: 0.6;
		padding: 0.4em;
	}

	.results {
		container-type: inline-size;
		min-width: 0;
		transition: opacity var(--quick) var(--ease-out);
	}

	.results.loading {
		opacity: 0.5;
	}

	.row-section + .row-section {
		margin-top: 1.6em;
	}

	.row-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.4em 1em;
		margin-bottom: 0.75em;
	}

	.publish-own {
		/* The heading stays as far from its tiles as the others are */
		margin-block: -0.4em;
	}

	/* `app.html` says before the first frame whether there was one the last time */
	:global(html:not([data-suggests])) .publish-own.awaiting {
		display: none;
	}

	/* On a line of its own on phones */
	@container (width < 36em) {
		.publish-own {
			margin-block: 0;
		}
	}

	.row-section h2 {
		display: flex;
		align-items: center;
		gap: 0.45em;
		margin: 0;
		font-family: var(--alternative-font);
		/* the longest subject names fit the smallest phones */
		font-size: min(1.25em, 5.6vw);
		line-height: 1.2;
	}

	/* part of the heading, in its own color */
	.row-icon {
		display: inline-flex;
		opacity: 0.55;
	}

	/* Two lines of tiles, the last one leading to the rest. How many fit depends on the
	   width, so each range hides the tiles past its second line, and the "see all" card
	   when nothing is hidden. */
	.row {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		gap: 0.7em;
	}

	@container (width < 36em) {
		.row {
			--columns: 2;
		}

		.row > :global(:nth-child(n + 4):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 5):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 6))) {
			display: none;
		}
	}

	@container (36em <= width < 49em) {
		.row {
			--columns: 3;
		}

		.row > :global(:nth-child(n + 6):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 7):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 8))) {
			display: none;
		}
	}

	@container (49em <= width < 60em) {
		.row {
			--columns: 4;
		}

		.row > :global(:nth-child(n + 8):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 9):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 10))) {
			display: none;
		}
	}

	@container (width >= 60em) {
		.row {
			--columns: 5;
		}

		.row > :global(:nth-child(n + 10):nth-last-child(n + 3)),
		.row > :global(:nth-child(n + 11):not(:last-child)),
		.row > :global(.see-all:not(:nth-child(n + 12))) {
			display: none;
		}
	}

	.row > :global(.see-all) {
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	.see-all-arrow {
		display: inline-flex;
		padding: 0.5em;
		margin-bottom: 0.6em;
		border-radius: 50%;
		background: var(--selected);
	}

	.see-all-arrow:dir(rtl) {
		transform: scaleX(-1);
	}

	.see-all-name {
		max-width: 100%;
		padding-inline: 0.4em;
		box-sizing: border-box;
		overflow-wrap: anywhere;
		hyphens: auto;
	}

	.see-all-label {
		font-weight: 600;
	}

	.see-all-name {
		font-size: 0.75em;
		opacity: 0.7;
	}

	.close-matches {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6em 1em;
		margin-bottom: 0.9em;
	}

	.close-matches p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.close-matches .load-more {
		font-size: 0.85em;
	}

	.results-heading {
		font-size: 0.9em;
		opacity: 0.7;
		margin: 0 0 0.6em;
	}

	/* Two to a line even on a phone, like the rows. */
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(12em, 100% / 2 - 0.7em), 1fr));
		gap: 0.7em;
	}

	.state {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		text-align: center;
		min-height: 12em;
		gap: 0.4em;
	}

	/* The ghost of the error pages. */
	.ghost {
		display: flex;
		font-size: 5em;
		opacity: 0.25;
	}

	.state .load-more {
		margin-top: 0.6em;
	}

	.state p {
		margin: 0;
		opacity: 0.75;
	}

	.spinner {
		height: 1.2em;
		width: 1.2em;
	}

	.more {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.6em;
		margin-top: 1em;
	}

	.load-more {
		font: inherit;
		font-family: var(--alternative-font);
		font-weight: 600;
		background: var(--surface);
		color: inherit;
		border: 1px solid var(--outline);
		border-radius: 0.5em;
		padding: 0.45em 1.4em;
		min-width: 12ch;
		min-height: 2.4em;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		transition:
			border-color var(--quick) var(--ease-out),
			background var(--quick) var(--ease-out);
	}

	.load-more:hover {
		border-color: var(--primary);
	}

	.load-more:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 2px;
	}

	.more-failed {
		margin: 0;
		text-align: center;
	}

	.load-more:disabled {
		cursor: progress;
	}

	@media print {
		/* Nothing on paper can be tapped */
		.search,
		.filterbar,
		.more {
			display: none;
		}

		/* The labels on the pictures are white on their own dark ground */
		.results {
			print-color-adjust: exact;
		}

		.results :global(.card) {
			break-inside: avoid;
		}

		.row-section h2 {
			break-after: avoid;
		}
	}
</style>
