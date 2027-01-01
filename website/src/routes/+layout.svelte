<script lang="ts">
	import '@fontsource/poppins/800.css';
	import '@fontsource-variable/atkinson-hyperlegible-next';
	import '@fontsource-variable/noto-sans';
	import '@fontsource-variable/noto-sans-arabic';
	import poppinsLatin from '@fontsource/poppins/files/poppins-latin-800-normal.woff2?url';
	// Fetched early so the text is already in its real font when it first appears.
	import atkinsonLatin from '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2?url';

	import { type Snippet, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { navigating, page } from '$app/state';
	import { openPopoversFromTheirButtons } from '$lib/animation/openFrom';
	import { glideBetweenPages } from '$lib/animation/tileTransition';
	import { fillInForOlderBrowsers } from '$lib/browser/olderBrowsers';
	import { restoreTypedFields } from '$lib/browser/typedFields';
	import { siteStarted } from '$lib/navigation/firstPage';
	import * as m from '$lib/paraglide/messages.js';
	import { clearOldGames } from './[[locale]]/host/answersSoFar';

	let { children }: { children?: Snippet } = $props();

	// Only for going to another page: a page whose query changes (a search) shows its own
	// loading state and keeps what is typed in it
	let navigatingBoolean = $derived(
		navigating.type !== null && navigating.to?.url.pathname !== navigating.from?.url.pathname
	);

	/** The picture shown with a link to the page: the page's own, if it has one. */
	let preview: { src: string; alt: string; width?: number; height?: number } = $derived(
		page.data.preview ?? {
			src: '/image.png',
			alt: 'Fuiz: Host Free Live Quizzes',
			width: 1200,
			height: 630
		}
	);

	/**
	 * Starts a timer that will call the provided function after the specified milliseconds.
	 * Returns a function that can be called to clear the timer before it executes.
	 */
	const startTimer = (f: () => void, ms: number) => {
		const timer = setTimeout(f, ms);
		return () => {
			clearTimeout(timer);
		};
	};

	let longNavigating = $state(false);

	// Over as soon as the new page is in, not when the navigation ends, which is a moment later.
	let loading = $derived(longNavigating && page.url.pathname === navigating.from?.url.pathname);

	let stopTimer = $state(() => {
		// left empty for a reason
	});

	$effect(() => {
		if (navigatingBoolean) {
			untrack(() => {
				stopTimer = startTimer(() => {
					longNavigating = true;
				}, 200);
			});
		} else {
			untrack(() => {
				stopTimer();
				longNavigating = false;
			});
		}
	});

	$effect(openPopoversFromTheirButtons);
	$effect(siteStarted);
	$effect(restoreTypedFields);
	// What a class answered shouldn't stay on a shared computer
	$effect(() => clearOldGames());

	glideBetweenPages();

	// Else Chrome on Android offers the app over the page, also to a class that is joining a game.
	// It stays in the browser's menu, and the help says so.
	$effect(() => {
		const keepBack = (event: Event) => event.preventDefault();
		window.addEventListener('beforeinstallprompt', keepBack);
		return () => window.removeEventListener('beforeinstallprompt', keepBack);
	});

	if (browser) fillInForOlderBrowsers();

	// Only for browsers from before 2024
	if (browser && !('popover' in HTMLElement.prototype)) import('@oddbird/popover-polyfill');
</script>

<svelte:head>
	<link rel="preload" href={atkinsonLatin} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={poppinsLatin} as="font" type="font/woff2" crossorigin="anonymous" />
	<meta property="og:url" content={page.url.origin + page.url.pathname} />
	<!-- Apps that show a preview of a link only follow the full address of its picture. -->
	<meta property="og:image" content={new URL(preview.src, page.url.origin).href} />
	<meta property="og:image:alt" content={preview.alt} />
	<!-- With its size known, the first person to share a link gets the picture too. -->
	{#if preview.width}
		<meta property="og:image:width" content={String(preview.width)} />
		<meta property="og:image:height" content={String(preview.height)} />
	{/if}
</svelte:head>

{@render children?.()}
<!-- The page being left stays, and can be used, until the next one is ready. -->
{#if loading}
	<div class="loading" role="status">
		<span>{m.loading()}</span>
	</div>
{/if}

<style>
	/* Along the top edge of the window, over whichever page is there */
	.loading {
		position: fixed;
		inset: 0 0 auto;
		height: 4px;
		z-index: 100;
		overflow: hidden;
		pointer-events: none;
		animation: appear var(--appear) var(--ease-out);
	}

	.loading::before {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--primary-ink);
		animation: along 1.2s ease-in-out infinite;
	}

	.loading span {
		position: absolute;
		clip-path: inset(50%);
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	@keyframes along {
		from {
			transform: translateX(-100%) scaleX(0.4);
		}
		to {
			transform: translateX(100%) scaleX(0.4);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.loading::before {
			animation: none;
		}
	}

	/* Read out by a screen reader, and nowhere to be seen */
	:global(.sr-only) {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* Text people wrote, in whatever language, reads in its own direction, so its question
	   mark isn't at the wrong end; it still lines up with the page around it. */
	:global(:where([dir='auto'])) {
		/* Chrome and Safari know it by the prefixed name */
		text-align: -webkit-match-parent;
		text-align: match-parent;
	}

	:root {
		/* What a phone's camera, rounded corners and home bar take of each side of the screen.
		   The page as a whole keeps clear of it, so only what is placed on the screen itself
		   has to, and backgrounds go on under it. */
		--safe-top: env(safe-area-inset-top, 0px);
		--safe-right: env(safe-area-inset-right, 0px);
		--safe-bottom: env(safe-area-inset-bottom, 0px);
		--safe-left: env(safe-area-inset-left, 0px);
		--safe: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
		--safe-x: calc(var(--safe-left) + var(--safe-right));
		--safe-y: calc(var(--safe-top) + var(--safe-bottom));

		/* The browser's own parts, like scrollbars, go dark with the device too. */
		color-scheme: light dark;

		/* surface */
		--surface: #fffbf5;
		--on-surface: #241f31;
		--surface-variant: #ede7df;
		--on-surface-variant: #4d4843;
		/* As plain colours, for browsers from before color-mix(): without its outline a field
		   there would look like plain text. */
		--outline: rgb(36 31 49 / 25%);

		/* Tonal steps between surface and surface-variant, for regions that separate by
		   fill instead of an outline: low for side panels, the plain container for dialogs,
		   high for items that sit on a container. */
		--surface-container-low: #f6f0e8;
		--surface-container: #efe9e1;
		--surface-container-high: #e7e0d7;
		/* Cards lie on the page: lighter than it in both themes, with a faint shadow.
		   --on-raised-fill takes the place of the high container inside them, and
		   --raised-hover is a lighter --hover, which turns white to a disabled-looking gray. */
		--surface-raised: #ffffff;
		--on-raised-fill: #e7e0d7;
		--raised-hover: rgb(36 31 49 / 5%);
		--shadow-color: rgb(36 31 49);
		--raised-shadow:
			0 0 0 1px color-mix(in srgb, var(--shadow-color) 3%, transparent),
			0 1px 3px 1px color-mix(in srgb, var(--shadow-color) 7%, transparent),
			0 2px 6px 2px color-mix(in srgb, var(--shadow-color) 3%, transparent);

		/* Text for destructive actions, like Delete. --primary is tuned for fills and is
		   hard to read as text on the container surfaces. */
		--danger: #b3101a;
		/* Material 3's error container: a soft fill for problems, no outline */
		--danger-container: #f9dedc;
		--on-danger-container: #410e0b;
		/* Washes laid over an item's own background: hover, press, and the chosen item in
		   a list, like the current language. */
		--hover: rgb(36 31 49 / 8%);
		--pressed: rgb(36 31 49 / 12%);
		--selected: rgb(36 31 49 / 14%);

		/* primary (brand red) */
		--primary: #d4131b;
		--primary-deep: #aa0f16;
		--on-primary: #ffffff;
		--primary-container: #ffdad6;
		--on-primary-container: #410002;

		/* secondary (indigo) */
		--secondary: #4a5078;
		--on-secondary: #ffffff;

		/* tertiary (warm gray) */
		--tertiary: #78736d;
		--on-tertiary: #ffffff;
		--tertiary-container: #e8e0d8;
		--on-tertiary-container: #2e2a25;

		/* fixed light/dark values (not theme-responsive) */
		--palette-light: #fffbf5;
		--palette-dark: #241f31;

		/* Game results. Deliberately not green/red: that is the pair red-green colour
		   blindness collapses, and here colour is the only thing separating correct from
		   incorrect. These are the Okabe-Ito blue and vermillion, which stay distinct under
		   deuteranopia, protanopia and tritanopia. Unanswered stays neutral. */
		--correct: #0072b2;
		/* Beside it, for what is near enough. */
		--correct-soft: color-mix(in srgb, var(--correct) 35%, transparent);
		--incorrect: #d55e00;

		/* Rewards on top of a result: the gold of the double-points chip and of a
		   streak. Never the incorrect colour's orange, which would read as a miss. */
		--reward: #ffc800;
		--reward-edge: #c79500;
		--on-reward: #4a3500;

		/* Motion: one curve for things arriving, one for a single pop. */
		--ease-out: cubic-bezier(0.2, 0.7, 0.2, 1);
		--ease-pop: cubic-bezier(0.34, 1.4, 0.64, 1);
		/* Its common times: answering a press or a pointer, appearing, moving to another place,
		   and leaving, which is quicker than arriving. */
		--quick: 120ms;
		--appear: 220ms;
		--move: 340ms;
		--leave: 120ms;

		/* Nothing moves then; what only fades still may, briefly. */
		@media (prefers-reduced-motion: reduce) {
			--appear: 150ms;
			--move: 0ms;
		}

		/* answer-button palette (8 colors, paired bg + deep) */
		--btn-bg-0: hsl(358, 84%, 45%);
		--btn-deep-0: hsl(358, 84%, 35%);
		--btn-bg-1: hsl(205, 84%, 30%);
		--btn-deep-1: hsl(205, 84%, 20%);
		--btn-bg-2: hsl(120, 83%, 18%);
		--btn-deep-2: hsl(120, 83%, 8%);
		--btn-bg-3: hsl(25, 84%, 48%);
		--btn-deep-3: hsl(25, 84%, 38%);
		--btn-bg-4: hsl(318, 84%, 25%);
		--btn-deep-4: hsl(318, 84%, 15%);
		--btn-bg-5: hsl(179, 84%, 32%);
		--btn-deep-5: hsl(179, 84%, 22%);
		--btn-bg-6: hsl(276, 75%, 58%);
		--btn-deep-6: hsl(276, 60%, 44%);
		--btn-bg-7: hsl(0, 0%, 20%);
		--btn-deep-7: hsl(0, 0%, 10%);

		/* The same colours as text or a bare icon on the page, where the fills are too close
		   to the background to read: too dark on a dark page, and orange and teal too light
		   on a light one. */
		--primary-ink: #d4131b;
		--btn-ink-0: hsl(358, 84%, 45%);
		--btn-ink-1: hsl(205, 84%, 30%);
		--btn-ink-2: hsl(120, 83%, 18%);
		--btn-ink-3: hsl(25, 84%, 40%);
		--btn-ink-4: hsl(318, 84%, 25%);
		--btn-ink-5: hsl(179, 84%, 27%);
		--btn-ink-6: hsl(276, 75%, 58%);
		--btn-ink-7: hsl(0, 0%, 20%);

		@media screen and (prefers-color-scheme: dark) {
			--surface: #23212a;
			--on-surface: #fffbf5;
			--surface-variant: #3c3a42;
			--on-surface-variant: #c9c4bf;
			--outline: rgb(255 251 245 / 25%);
			--surface-container-low: #2a2831;
			--surface-container: #323039;
			--surface-container-high: #3c3a43;
			--surface-raised: #3c3a43;
			--on-raised-fill: #4a4852;
			--raised-hover: rgb(255 251 245 / 8%);
			--hover: rgb(255 251 245 / 8%);
			--pressed: rgb(255 251 245 / 12%);
			--selected: rgb(255 251 245 / 14%);
			--shadow-color: #000;
			/* The darkest answers get an edge lighter than their face: a darker one is lost on the page. */
			--btn-deep-1: hsl(205, 70%, 38%);
			--btn-deep-2: hsl(120, 60%, 25%);
			--btn-deep-4: hsl(318, 55%, 40%);
			--btn-deep-7: hsl(0, 0%, 38%);
			/* Lighter than the fills, to read as text on the dark page. */
			--primary-ink: hsl(358, 75%, 69%);
			--btn-ink-0: hsl(358, 75%, 69%);
			--btn-ink-1: hsl(205, 75%, 57%);
			--btn-ink-2: hsl(120, 75%, 40%);
			--btn-ink-3: hsl(25, 75%, 55%);
			--btn-ink-4: hsl(318, 75%, 67%);
			--btn-ink-5: hsl(179, 75%, 38%);
			--btn-ink-6: hsl(276, 75%, 71%);
			--btn-ink-7: hsl(0, 0%, 72%);
			--correct-soft: hsl(205 75% 57% / 60%);
			--danger: #ffb4ab;
			--danger-container: #8c1d18;
			--on-danger-container: #f9dedc;

			--primary: #d4131b;
			--on-primary: #ffffff;
			--primary-container: #930009;
			--on-primary-container: #ffdad6;

			--secondary: #4a5078;
			--on-secondary: #ffffff;

			--tertiary: #78736d;
			--on-tertiary: #ffffff;
			--tertiary-container: #4b4641;
			--on-tertiary-container: #e8e0d8;
		}
	}

	:global(html[data-theme='light']) {
		--surface: #fffbf5;
		--on-surface: #241f31;
		--surface-variant: #ede7df;
		--on-surface-variant: #4d4843;
		--outline: rgb(36 31 49 / 25%);
		--surface-container-low: #f6f0e8;
		--surface-container: #efe9e1;
		--surface-container-high: #e7e0d7;
		--surface-raised: #ffffff;
		--on-raised-fill: #e7e0d7;
		--raised-hover: rgb(36 31 49 / 5%);
		--hover: rgb(36 31 49 / 8%);
		--pressed: rgb(36 31 49 / 12%);
		--selected: rgb(36 31 49 / 14%);
		--shadow-color: rgb(36 31 49);
		--danger: #b3101a;
		/* Material 3's error container: a soft fill for problems, no outline */
		--danger-container: #f9dedc;
		--on-danger-container: #410e0b;

		--primary: #d4131b;
		--on-primary: #ffffff;
		--primary-container: #ffdad6;
		--on-primary-container: #410002;

		--secondary: #4a5078;
		--on-secondary: #ffffff;

		--tertiary: #78736d;
		--on-tertiary: #ffffff;
		--tertiary-container: #e8e0d8;
		--on-tertiary-container: #2e2a25;

		--btn-deep-1: hsl(205, 84%, 20%);
		--btn-deep-2: hsl(120, 83%, 8%);
		--btn-deep-4: hsl(318, 84%, 15%);
		--btn-deep-7: hsl(0, 0%, 10%);
		--primary-ink: #d4131b;
		--btn-ink-0: hsl(358, 84%, 45%);
		--btn-ink-1: hsl(205, 84%, 30%);
		--btn-ink-2: hsl(120, 83%, 18%);
		--btn-ink-3: hsl(25, 84%, 40%);
		--btn-ink-4: hsl(318, 84%, 25%);
		--btn-ink-5: hsl(179, 84%, 27%);
		--btn-ink-6: hsl(276, 75%, 58%);
		--btn-ink-7: hsl(0, 0%, 20%);
		--correct-soft: color-mix(in srgb, var(--correct) 35%, transparent);

		color-scheme: light;
	}

	/* Paper is always light: these inks would hardly show on it. */
	@media screen {
		:global(html[data-theme='dark']) {
			--surface: #23212a;
			--on-surface: #fffbf5;
			--surface-variant: #3c3a42;
			--on-surface-variant: #c9c4bf;
			--outline: rgb(255 251 245 / 25%);
			--surface-container-low: #2a2831;
			--surface-container: #323039;
			--surface-container-high: #3c3a43;
			--surface-raised: #3c3a43;
			--on-raised-fill: #4a4852;
			--raised-hover: rgb(255 251 245 / 8%);
			--hover: rgb(255 251 245 / 8%);
			--pressed: rgb(255 251 245 / 12%);
			--selected: rgb(255 251 245 / 14%);
			--shadow-color: #000;
			/* The darkest answers get an edge lighter than their face: a darker one is lost on the page. */
			--btn-deep-1: hsl(205, 70%, 38%);
			--btn-deep-2: hsl(120, 60%, 25%);
			--btn-deep-4: hsl(318, 55%, 40%);
			--btn-deep-7: hsl(0, 0%, 38%);
			/* Lighter than the fills, to read as text on the dark page. */
			--primary-ink: hsl(358, 75%, 69%);
			--btn-ink-0: hsl(358, 75%, 69%);
			--btn-ink-1: hsl(205, 75%, 57%);
			--btn-ink-2: hsl(120, 75%, 40%);
			--btn-ink-3: hsl(25, 75%, 55%);
			--btn-ink-4: hsl(318, 75%, 67%);
			--btn-ink-5: hsl(179, 75%, 38%);
			--btn-ink-6: hsl(276, 75%, 71%);
			--btn-ink-7: hsl(0, 0%, 72%);
			--correct-soft: hsl(205 75% 57% / 60%);
			--danger: #ffb4ab;
			--danger-container: #8c1d18;
			--on-danger-container: #f9dedc;

			--primary: #d4131b;
			--on-primary: #ffffff;
			--primary-container: #930009;
			--on-primary-container: #ffdad6;

			--secondary: #4a5078;
			--on-secondary: #ffffff;

			--tertiary: #78736d;
			--on-tertiary: #ffffff;
			--tertiary-container: #4b4641;
			--on-tertiary-container: #e8e0d8;

			color-scheme: dark;
		}
	}

	@font-face {
		font-family: 'Atkinson Hyperlegible Next Variable Fallback';
		/* Liberation Sans and Arimo share Arial's metrics, for Linux and ChromeOS */
		src: local('Arial'), local('Liberation Sans'), local('Arimo');
		/* Atkinson Hyperlegible Next runs 98.8% as wide as Arial */
		size-adjust: 98.8%;
		/* Atkinson's ascent is 0.98em and descent 0.32em; size-adjust scales these
		   overrides too, so they are divided by 0.988 to land on the same line height */
		ascent-override: 99.2%;
		descent-override: 32.4%;
		line-gap-override: 0%;
	}

	/* Without a bold face the browser fakes bold from Arial, which is wider than
	   Atkinson's bold and makes headings rewrap when the real font arrives. */
	@font-face {
		font-family: 'Atkinson Hyperlegible Next Variable Fallback';
		font-weight: 700;
		src:
			local('Arial Bold'), local('Arial-BoldMT'), local('Liberation Sans Bold'),
			local('LiberationSans-Bold'), local('Arimo Bold');
		/* Atkinson Hyperlegible Next bold runs 99.1% as wide as Arial Bold */
		size-adjust: 99.1%;
		ascent-override: 98.9%;
		descent-override: 32.3%;
		line-gap-override: 0%;
	}

	/* Stands in for Poppins while it loads. Limited to the characters Poppins covers,
	   so other scripts still fall through to Atkinson and Noto. */
	@font-face {
		font-family: 'Poppins Fallback';
		font-weight: 800;
		src:
			local('Arial Bold'), local('Arial-BoldMT'), local('Liberation Sans Bold'),
			local('LiberationSans-Bold'), local('Arimo Bold');
		unicode-range:
			U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308,
			U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD,
			U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F,
			U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF;
		/* Poppins ExtraBold runs 106.9% as wide as Arial Bold; its ascent, descent and
		   line gap are 1.05em, 0.35em and 0.1em, divided by 1.069 because size-adjust
		   scales the overrides too */
		size-adjust: 106.9%;
		ascent-override: 98.2%;
		descent-override: 32.7%;
		line-gap-override: 9.4%;
	}

	:global(body) {
		--main-font: 'Atkinson Hyperlegible Next Variable', 'Noto Sans Variable', 'Noto Sans Arabic Variable', 'Atkinson Hyperlegible Next Variable Fallback', sans-serif;
		font-family: var(--main-font);
		--alternative-font: 'Poppins', 'Poppins Fallback', 'Atkinson Hyperlegible Next Variable', 'Noto Sans Variable', 'Noto Sans Arabic Variable', 'Atkinson Hyperlegible Next Variable Fallback', sans-serif;
		/* 20px, or more for people who have set their browser to larger text */
		font-size: 125%;
		color: var(--on-surface);
		/* With large text on a phone one long word would make the whole page scroll sideways. */
		overflow-wrap: break-word;
	}

	:global(html) {
		box-sizing: border-box;
		padding: var(--safe);
		background: var(--surface);
		/* No rubber-band past the page edges: it shows a plain strip above the home page's
		   gradient, and pull-to-refresh can drop a player out of a running game. */
		overscroll-behavior-y: none;
	}

	/* The browser's own colour clashes with some of the answers', or hardly shows on them. */
	:global([class*='palette-'] :is(input, textarea)::selection) {
		background: #fff;
		color: var(--btn-deep);
	}

	:global(.palette-0) {
		--btn-bg: var(--btn-bg-0);
		--btn-deep: var(--btn-deep-0);
		--btn-ink: var(--btn-ink-0);
	}
	:global(.palette-1) {
		--btn-bg: var(--btn-bg-1);
		--btn-deep: var(--btn-deep-1);
		--btn-ink: var(--btn-ink-1);
	}
	:global(.palette-2) {
		--btn-bg: var(--btn-bg-2);
		--btn-deep: var(--btn-deep-2);
		--btn-ink: var(--btn-ink-2);
	}
	:global(.palette-3) {
		--btn-bg: var(--btn-bg-3);
		--btn-deep: var(--btn-deep-3);
		--btn-ink: var(--btn-ink-3);
	}
	:global(.palette-4) {
		--btn-bg: var(--btn-bg-4);
		--btn-deep: var(--btn-deep-4);
		--btn-ink: var(--btn-ink-4);
	}
	:global(.palette-5) {
		--btn-bg: var(--btn-bg-5);
		--btn-deep: var(--btn-deep-5);
		--btn-ink: var(--btn-ink-5);
	}
	:global(.palette-6) {
		--btn-bg: var(--btn-bg-6);
		--btn-deep: var(--btn-deep-6);
		--btn-ink: var(--btn-ink-6);
	}
	:global(.palette-7) {
		--btn-bg: var(--btn-bg-7);
		--btn-deep: var(--btn-deep-7);
		--btn-ink: var(--btn-ink-7);
	}

	/* named (non-numbered) palettes for CTAs that aren't part of the 8-color answer set */
	:global(.palette-secondary) {
		--btn-bg: var(--secondary);
		--btn-deep: #3b4060;
		--btn-fg: var(--on-secondary);
	}
	:global(.palette-tertiary) {
		--btn-bg: var(--tertiary);
		--btn-deep: #605c57;
		--btn-fg: var(--on-tertiary);
	}
	:global(.palette-gitlab) {
		--btn-bg: #fc6d26;
		--btn-deep: #e24329;
		--btn-fg: #ffffff;
	}
	:global(.palette-slack) {
		--btn-bg: #4a154b;
		--btn-deep: #3a1039;
		--btn-fg: #ffffff;
	}
	:global(.palette-ghost) {
		--btn-bg: var(--surface);
		--btn-deep: currentcolor;
		/* As light as the page, so nothing else would show where it ends */
		--btn-outline: currentcolor;
		--btn-lip: 0em;
		--btn-fg: currentcolor;
	}

	/* What text is typed into, and what a choice is made from: one box all over the site. */
	:global(.text-box) {
		box-sizing: border-box;
		border: 2px solid var(--outline);
		border-radius: 0.65em;
		background-color: var(--surface-raised);
		color: var(--on-surface);
		transition: border-color var(--quick) var(--ease-out);
	}

	@media (hover: hover) {
		:global(.text-box:hover) {
			border-color: color-mix(in srgb, var(--on-surface) 45%, transparent);
		}
	}

	/* Dark rather than red, which would say that something is wrong with it. */
	:global(.text-box:is(input, textarea):focus) {
		outline: none;
		border-color: var(--on-surface);
	}

	:global(.text-box::placeholder) {
		color: inherit;
		opacity: 0.68;
	}

	:global(.text-box:disabled) {
		background-color: transparent;
		color: var(--on-surface-variant);
		cursor: not-allowed;
	}

	:global([popover].fuiz-popover) {
		background-color: var(--surface-container-high);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 0.7em;
		padding: 0.4em 0.7em;
		font-size: inherit;
		color: inherit;
		margin: 0;
		inset: auto;
		position-area: top;
		box-shadow:
			0 1px 3px color-mix(in srgb, var(--shadow-color) 12%, transparent),
			0 8px 24px color-mix(in srgb, var(--shadow-color) 24%, transparent);
	}

	/* How wide a page is, and how far from the edges of the window. Going from one page to another
	   moves nothing sideways. */
	:global(.page-width) {
		box-sizing: border-box;
		width: 100%;
		max-width: 81rem;
		margin-inline: auto;
		padding-inline: clamp(1rem, 3vw, 2rem);
	}

	/* What opens over the page to choose or do something in: outlined as a text box is, on the
	   thick lower edge of a button */
	:global([popover].floating) {
		box-sizing: border-box;
		background: var(--surface-raised);
		border: 2px solid var(--floating-edge);
		border-radius: 0.9em;
		color: var(--on-surface);
		--floating-edge: color-mix(in srgb, var(--on-surface) 28%, var(--surface-raised));
		box-shadow:
			0 0.2em 0 var(--floating-edge),
			0 0.6em 1.2em color-mix(in srgb, var(--shadow-color) 16%, transparent);
	}

	/* Menus and notes grow a little out of their button ($lib/animation/openFrom says from which
	   side) and are gone faster. One being closed can't be pressed any more. */
	@supports selector(:popover-open) {
		:global([popover]:popover-open) {
			transition:
				/* Soon solid, or its words mix with those under it */
				opacity 100ms linear,
				scale var(--appear) var(--ease-out),
				overlay var(--appear) allow-discrete,
				display var(--appear) allow-discrete;
		}

		@starting-style {
			:global([popover]:popover-open) {
				opacity: 0;
			}
		}

		/* Elsewhere it would fall behind the page while closing, so there it closes at once. */
		@supports (overlay: auto) {
			:global([popover]:not(:popover-open)) {
				opacity: 0;
				pointer-events: none;
				transition:
					opacity var(--leave) var(--ease-out),
					scale var(--leave) var(--ease-out),
					overlay var(--leave) allow-discrete,
					display var(--leave) allow-discrete;
			}
		}

		@media (prefers-reduced-motion: no-preference) {
			@starting-style {
				:global([popover]:popover-open) {
					scale: 0.94;
				}
			}

			@supports (overlay: auto) {
				:global([popover]:not(:popover-open)) {
					scale: 0.97;
				}
			}
		}
	}

	/* The theme changes everywhere in one go: parts with a transition of their own would trail
	   behind the rest. */
	:global(html[data-switching] *),
	:global(html[data-switching] *::before),
	:global(html[data-switching] *::after) {
		transition: none !important;
	}

	/* A finger leaves the last thing it touched pointed at, which would look chosen. */
	@media (hover: none) {
		:global(html:root:root) {
			--hover: transparent;
			--raised-hover: transparent;
		}
	}

	/* The picture and title that glide from one page to the next (see $lib/tileTransition).
	   Around them the new page is there from the first frame, and the old one, on top of it,
	   is soon gone. By themselves the two would be added up, which flashes. */
	:global(html[data-gliding]::view-transition-new(root)) {
		animation: none;
	}

	:global(html[data-gliding]::view-transition-old(root)) {
		z-index: 1;
		animation: glide-leave var(--leave) var(--ease-out) both;
	}

	@keyframes -global-glide-leave {
		to {
			opacity: 0;
		}
	}

	@keyframes -global-glide-appear {
		from {
			opacity: 0;
		}
	}

	/* The pictures keep their shape as the frame changes. */
	:global(::view-transition-old(fuiz-cover)),
	:global(::view-transition-new(fuiz-cover)) {
		height: 100%;
		object-fit: cover;
	}

	:global(::view-transition-group(fuiz-cover)) {
		overflow: clip;
		border-radius: 0.5em;
	}

	:global(::view-transition-group(fuiz-cover)),
	:global(::view-transition-group(fuiz-title)) {
		animation-duration: 300ms;
		animation-timing-function: var(--ease-out);
	}

	/* The title is set in another font and size on each page, which would smear when stretched
	   into one another: the new one makes the way as it is. */
	:global(::view-transition-group(fuiz-title)) {
		z-index: 1;
	}

	:global(::view-transition-old(fuiz-title)),
	:global(::view-transition-new(fuiz-title)) {
		width: auto;
		height: auto;
		animation: glide-appear var(--leave) var(--ease-out) both;
	}

	:global(::view-transition-old(fuiz-title)) {
		animation-name: glide-leave;
	}

	:global(html[dir='rtl']::view-transition-old(fuiz-title)),
	:global(html[dir='rtl']::view-transition-new(fuiz-title)) {
		inset: 0 0 auto auto;
	}
</style>
