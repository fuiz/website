<script lang="ts">
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import { GRADE_ORDER, gradeLabel } from '$lib/gradeLabels';
	import * as m from '$lib/paraglide/messages.js';
	import type { Base64Media } from '$lib/types';
	import { subjects as allSubjects } from '$lib/types';
	import Chip from '$lib/ui/Chip.svelte';
	import ContentLanguageSelect from '$lib/ui/ContentLanguageSelect.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import LibraryTile from '$lib/ui/LibraryTile.svelte';
	import RegularCheckbox from '$lib/ui/regular-checkbox.svelte';
	import WavyCircular from '$lib/ui/WavyCircular.svelte';
	import CoverPicker from './CoverPicker.svelte';

	let {
		title,
		slidesCount,
		images,
		cover = $bindable(),
		blocked,
		publishError,
		progress = undefined,
		author = $bindable(''),
		lang = $bindable(''),
		subjects = $bindable<string[]>([]),
		grades = $bindable<string[]>([]),
		onSubmit
	}: {
		title: string;
		slidesCount: number;
		/** The slide images, to pick the cover from */
		images: Base64Media[];
		cover?: Base64Media;
		/** Why the quiz can't be published as it is (a problem to fix in the editor) */
		blocked?: string;
		publishError?: string;
		/** Set while publishing: what to say, and how far along it is when that can be counted. */
		progress?: { label: string; value: number | undefined };
		author?: string;
		lang?: string;
		subjects?: string[];
		grades?: string[];
		/** Called when everything needed is filled in */
		onSubmit: () => void;
	} = $props();

	let agreed = $state(false);
	/** Problems are pointed out once someone tries to submit, not while they fill the form in */
	let tried = $state(false);

	let missing = $derived({
		subject: subjects.length === 0,
		author: author.trim().length === 0,
		agreement: !agreed
	});

	const toggle = (list: string[], value: string) =>
		list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

	function submit() {
		tried = true;
		const first = (['subject', 'author', 'agreement'] as const).find((field) => missing[field]);
		if (first) {
			document.getElementById(`publish-${first}`)?.focus();
			return;
		}
		if (!blocked) onSubmit();
	}
</script>

<form
	class="layout"
	novalidate
	onsubmit={(e) => {
		e.preventDefault();
		submit();
	}}
>
	<aside class="preview">
		<span class="eyebrow">{m.how_it_appears()}</span>
		<div class="tile-frame">
			<LibraryTile
				{title}
				image={cover ? { src: cover.Image.Base64.data, alt: cover.Image.Base64.alt } : undefined}
				{slidesCount}
				community
				subject={subjects[0]}
			/>
		</div>
		<CoverPicker {images} alt={title} bind:cover />
	</aside>

	<div class="fields">
		<section>
			<h2 class="eyebrow">{m.subject()}</h2>
			<div class="chips" id="publish-subject" tabindex="-1">
				{#each allSubjects as subject (subject)}
					<Chip
						size="sm"
						selected={subjects.includes(subject)}
						onclick={() => (subjects = toggle(subjects, subject))}
					>
						{subject}
					</Chip>
				{/each}
			</div>
			{#if tried && missing.subject}
				<p class="problem" role="alert">{m.need_subject()}</p>
			{/if}
		</section>

		<section>
			<h2 class="eyebrow">{m.grade()} <span class="optional">{m.optional()}</span></h2>
			<div class="chips">
				{#each GRADE_ORDER as grade (grade)}
					<Chip
						size="sm"
						selected={grades.includes(grade)}
						onclick={() => (grades = toggle(grades, grade))}
					>
						{gradeLabel(grade)}
					</Chip>
				{/each}
			</div>
		</section>

		<section class="pair">
			<div class="field">
				<label class="eyebrow" for="publish-author">{m.author()}</label>
				<input
					id="publish-author"
					class="text"
					class:invalid={tried && missing.author}
					type="text"
					autocomplete="name"
					aria-describedby="publish-author-help"
					bind:value={author}
				/>
				<p id="publish-author-help" class="help" class:problem={tried && missing.author}>
					{tried && missing.author ? m.need_author() : m.author_help()}
				</p>
			</div>
			<div class="field">
				<span class="eyebrow">{m.language()}</span>
				<ContentLanguageSelect bind:value={lang} id="publish-language" />
			</div>
		</section>

		<section>
			<h2 class="eyebrow">{m.library_guidelines()}</h2>
			<div class="guidelines">
				<ul>
					<li>{m.guideline_accurate()}</li>
					<li>{m.guideline_all_ages()}</li>
					<li>{m.guideline_useful()}</li>
					{#if images.length > 0}
						<li>{m.guideline_images()}</li>
					{/if}
				</ul>
				<button
					type="button"
					id="publish-agreement"
					class="agree"
					role="checkbox"
					aria-checked={agreed}
					onclick={() => (agreed = !agreed)}
				>
					<RegularCheckbox checked={agreed} />
					<span>{m.agree_guidelines()}</span>
				</button>
			</div>
			{#if tried && missing.agreement}
				<p class="problem" role="alert">{m.need_agreement()}</p>
			{/if}
		</section>

		<div class="submit">
			{#if blocked ?? publishError}
				<ErrorMessage errorMessage={blocked ?? publishError ?? ''} />
			{/if}
			<div class="button">
				<FancyButton disabled={blocked !== undefined || progress !== undefined}>
					<div class="btn-label">
						{#if progress}
							<!-- Sending the quiz and counting the steps are separate indicators,
							     so the switch between them starts the second one fresh. -->
							{#key progress.value === undefined}
								<WavyCircular value={progress.value} size={26} thick label={progress.label} />
							{/key}
							<span aria-live="polite">{progress.label}</span>
						{:else}
							{m.submit_for_review()}
						{/if}
					</div>
				</FancyButton>
			</div>
		</div>
	</div>
</form>

<style>
	.layout {
		display: grid;
		/* close to a library tile's own width, so the preview is true to size */
		grid-template-columns: 15em minmax(0, 1fr);
		gap: 2.5em;
		align-items: start;
	}

	.preview {
		position: sticky;
		top: 1em;
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.tile-frame {
		border-radius: 0.7em;
		overflow: hidden;
		background: var(--surface-container);
	}

	/* Field labels, as on the library's quiz page */
	.eyebrow {
		margin: 0;
		font-size: 0.75em;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		opacity: 0.6;
	}

	.tile-frame + :global(*) {
		margin-top: 1em;
	}

	.optional {
		margin-inline-start: 0.3em;
		font-weight: 400;
		letter-spacing: normal;
		text-transform: none;
		opacity: 0.8;
	}

	.fields {
		display: flex;
		flex-direction: column;
		gap: 2.2em;
		min-width: 0;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 0.55em;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35em;
		border-radius: 0.5em;
		outline: none;
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75em;
		align-items: start;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.text {
		appearance: none;
		box-sizing: border-box;
		width: 100%;
		padding: 0.35em 0.8em;
		line-height: 1.4;
		border: 1px solid var(--outline);
		border-radius: 0.7em;
		background: none;
		color: inherit;
		font: inherit;
		transition: border-color 100ms ease-out;
	}

	.text:focus {
		outline: none;
		border-color: var(--primary);
	}

	.text.invalid {
		border-color: var(--danger);
	}

	.help {
		margin: 0;
		font-size: 0.8em;
		opacity: 0.6;
	}

	.problem {
		margin: 0;
		font-size: 0.85em;
		color: var(--danger);
	}

	.help.problem {
		opacity: 1;
	}

	.guidelines {
		padding: 0.9em 1.1em;
		border-radius: 0.7em;
		background: var(--surface-container);
		font-size: 0.9em;
		line-height: 1.5;
	}

	.guidelines ul {
		margin: 0;
		padding-inline-start: 1.1em;
	}

	.guidelines li {
		opacity: 0.85;
	}

	/* The agreement closes the guidelines it confirms, under a rule */
	.agree {
		appearance: none;
		display: flex;
		align-items: center;
		gap: 0.7em;
		width: calc(100% + 1.2em);
		margin: 0.6em -0.6em 0;
		padding: 0.6em;
		border-top: 1px solid color-mix(in srgb, var(--on-surface) 15%, transparent);
		border-inline: none;
		border-bottom: none;
		border-radius: 0 0 0.5em 0.5em;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition: background 100ms ease-out;
	}

	.agree:where(:hover, :focus-visible) {
		background: var(--hover);
	}

	.submit {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		margin-top: -0.8em;
	}

	.button {
		align-self: flex-start;
		min-width: 14em;
	}

	.btn-label {
		/* The indicator in the button's own white, on the disabled grey. */
		--wavy-active: currentColor;
		--wavy-track: color-mix(in srgb, currentColor 30%, transparent);
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5em;
		min-height: 1.3em;
		padding-inline: 1em;
		font-family: var(--alternative-font);
	}

	@media (max-width: 48em) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
			gap: 2em;
		}

		.preview {
			position: static;
		}

		/* A compact row on phones, so the form starts on the first screen */
		.tile-frame :global(.tile) {
			display: grid;
			grid-template-columns: 7.5em minmax(0, 1fr);
			align-items: center;
		}

		.tile-frame :global(.media) {
			aspect-ratio: 3 / 2;
		}

		.tile-frame :global(.community),
		.tile-frame :global(.count) {
			display: none;
		}

		.pair {
			grid-template-columns: minmax(0, 1fr);
			row-gap: 1.2em;
		}

		.button {
			align-self: stretch;
		}
	}
</style>
