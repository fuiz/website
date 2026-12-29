<script lang="ts">
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import { GRADE_ORDER, gradeLabel } from '$lib/gradeLabels';
	import * as m from '$lib/paraglide/messages.js';
	import { subjectLabel, subjectsByLabel } from '$lib/subjectStyle';
	import type { Base64Media } from '$lib/types';
	import Chip from '$lib/ui/Chip.svelte';
	import ContentLanguageSelect from '$lib/ui/ContentLanguageSelect.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import LibraryTile from '$lib/ui/LibraryTile.svelte';
	import RegularCheckbox from '$lib/ui/regular-checkbox.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import WavyCircular from '$lib/ui/WavyCircular.svelte';
	import CoverPicker from './CoverPicker.svelte';

	let {
		title,
		slidesCount,
		images,
		cover = $bindable(),
		blocked,
		fix,
		publishError,
		progress = undefined,
		author = $bindable(''),
		lang = $bindable(''),
		subjects = $bindable<string[]>([]),
		grades = $bindable<string[]>([]),
		confirmed = $bindable<string[]>([]),
		onSubmit
	}: {
		title: string;
		slidesCount: number;
		/** The slide images, to pick the cover from */
		images: Base64Media[];
		/** null for no picture */
		cover?: Base64Media | null;
		/** Why the quiz can't be published as it is: problems to fix in the editor, one per line */
		blocked?: string[];
		/** Where to fix the problem, in the quiz or in publishing it, when there is one place to go */
		fix?: { label: string; href: string };
		publishError?: string;
		/** Set while publishing: what to say, and how far along it is when that can be counted. */
		progress?: { label: string; value: number | undefined };
		author?: string;
		lang?: string;
		subjects?: string[];
		grades?: string[];
		/** The guidelines confirmed so far */
		confirmed?: string[];
		/** Called when everything needed is filled in */
		onSubmit: () => void;
	} = $props();

	/** Each guideline is confirmed on its own, in `confirmed`, so each gets read */
	let guidelines = $derived([
		{ id: 'accurate', label: m.guideline_accurate() },
		{ id: 'all-ages', label: m.guideline_all_ages() },
		{ id: 'useful', label: m.guideline_useful() },
		...(images.length > 0 ? [{ id: 'images', label: m.guideline_images() }] : [])
	]);
	/** Problems are pointed out once someone tries to submit, not while they fill the form in */
	let tried = $state(false);

	let firstUnconfirmed = $derived(guidelines.find((g) => !confirmed.includes(g.id)));
	let missing = $derived({
		subject: subjects.length === 0,
		author: author.trim().length === 0,
		agreement: firstUnconfirmed !== undefined
	});

	const toggle = (list: string[], value: string) =>
		list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

	function submit() {
		tried = true;
		const first = (['subject', 'author', 'agreement'] as const).find((field) => missing[field]);
		if (first) {
			const id = first === 'agreement' ? `guideline-${firstUnconfirmed?.id}` : first;
			document.getElementById(`publish-${id}`)?.focus();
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
		<SectionLabel as="span">{m.how_it_appears()}</SectionLabel>
		<div class="tile-frame">
			<LibraryTile
				{title}
				image={cover ? { src: cover.Image.Base64.data, alt: cover.Image.Base64.alt } : undefined}
				{slidesCount}
				community
				details={subjects[0] && subjectLabel(subjects[0])}
			/>
		</div>
		<CoverPicker {images} alt={title} bind:cover />
	</aside>

	<div class="fields">
		<section>
			<SectionLabel as="h2">{m.subject()}</SectionLabel>
			<div
				class="chips"
				id="publish-subject"
				tabindex="-1"
				role="group"
				aria-label={m.subject()}
				aria-describedby={tried && missing.subject ? 'publish-subject-problem' : undefined}
			>
				{#each subjectsByLabel() as subject (subject)}
					<Chip
						size="sm"
						selected={subjects.includes(subject)}
						onclick={() => (subjects = toggle(subjects, subject))}
					>
						{subjectLabel(subject)}
					</Chip>
				{/each}
			</div>
			{#if tried && missing.subject}
				<p id="publish-subject-problem" class="problem" role="alert">{m.need_subject()}</p>
			{/if}
		</section>

		<section>
			<SectionLabel as="h2">{m.grade()} <span class="optional">{m.optional()}</span></SectionLabel>
			<div class="chips" role="group" aria-label={m.grade()}>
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
				<SectionLabel as="label" for="publish-author">{m.author()}</SectionLabel>
				<input
					id="publish-author"
					class={['text', { invalid: tried && missing.author }]}
					type="text"
					autocomplete="name"
					dir="auto"
					aria-required="true"
					aria-invalid={tried && missing.author}
					aria-describedby="publish-author-help"
					bind:value={author}
				/>
				<p id="publish-author-help" class={['help', { problem: tried && missing.author }]}>
					{tried && missing.author ? m.need_author() : m.author_help()}
				</p>
			</div>
			<div class="field">
				<SectionLabel as="span">{m.language()}</SectionLabel>
				<ContentLanguageSelect bind:value={lang} id="publish-language" />
			</div>
		</section>

		<section>
			<SectionLabel as="h2">{m.library_guidelines()}</SectionLabel>
			<div class="guidelines">
				{#each guidelines as guideline (guideline.id)}
					{const checked = $derived(confirmed.includes(guideline.id))}
					<button
						type="button"
						id="publish-guideline-{guideline.id}"
						class="agree"
						role="checkbox"
						aria-checked={checked}
						onclick={() => (confirmed = toggle(confirmed, guideline.id))}
					>
						<RegularCheckbox {checked} />
						<span>{guideline.label}</span>
					</button>
				{/each}
			</div>
			{#if tried && missing.agreement}
				<p class="problem" role="alert">{m.need_agreement()}</p>
			{/if}
		</section>

		<div class="submit">
			{#if blocked ?? publishError}
				<ErrorMessage errorMessage={blocked ?? publishError ?? ''} {fix} />
			{/if}
			<div class="button">
				<FancyButton type="submit" disabled={blocked !== undefined || progress !== undefined}>
					<span class="btn-label">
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
					</span>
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
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	.tile-frame + :global(*) {
		margin-top: 1em;
	}

	/* A plain aside in the label: the body font, as the label's own font comes only in bold */
	.optional {
		margin-inline-start: 0.3em;
		font-family: var(--main-font);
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
		transition: border-color var(--quick) var(--ease-out);
	}

	.text.invalid {
		border-color: var(--danger);
	}

	/* a missing name still shows where the keyboard is: that is where it was just sent */
	.text:focus {
		outline: 1px solid var(--primary-ink);
		border-color: var(--primary-ink);
	}

	.help {
		margin: 0;
		font-size: 0.8em;
		opacity: 0.75;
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
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.1em;
	}

	.agree {
		appearance: none;
		display: inline-flex;
		align-items: center;
		gap: 0.6em;
		margin-inline-start: -0.5em;
		padding-block: 0.35em;
		padding-inline: 0.5em 0.6em;
		border: none;
		border-radius: 0.5em;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition: background var(--quick) var(--ease-out);
	}

	.agree:hover {
		background: var(--hover);
	}

	.agree:focus-visible {
		outline: 2px solid var(--on-surface);
		outline-offset: 1px;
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
