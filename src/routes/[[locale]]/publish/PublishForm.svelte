<script lang="ts">
	import ErrorMessage from '$lib/feedback/ErrorMessage.svelte';
	import { GRADE_ORDER, gradeLabel } from '$lib/gradeLabels';
	import { licenseUrl, PUBLISHED_LICENSE } from '$lib/licenses';
	import * as m from '$lib/paraglide/messages.js';
	import { subjectLabel, subjectsByLabel } from '$lib/subjectStyle';
	import type { Base64Media } from '$lib/types';
	import ContentLanguageSelect from '$lib/ui/ContentLanguageSelect.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import LibraryTile from '$lib/ui/LibraryTile.svelte';
	import RegularCheckbox from '$lib/ui/regular-checkbox.svelte';
	import SelectMenu from '$lib/ui/SelectMenu.svelte';
	import SelectOption from '$lib/ui/SelectOption.svelte';
	import SelectTrigger from '$lib/ui/SelectTrigger.svelte';
	import WavyCircular from '$lib/ui/WavyCircular.svelte';
	import Useful from '~icons/ui/bulb';
	import AllAges from '~icons/ui/people';
	import Images from '~icons/ui/picture';
	import Accurate from '~icons/ui/target';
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
		agreed = $bindable(false),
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
		/** To the guidelines and the license */
		agreed?: boolean;
		/** Called when everything needed is filled in */
		onSubmit: () => void;
	} = $props();

	let guidelines = $derived([
		{ Icon: Accurate, label: m.guideline_accurate() },
		{ Icon: AllAges, label: m.guideline_all_ages() },
		{ Icon: Useful, label: m.guideline_useful() },
		...(images.length > 0 ? [{ Icon: Images, label: m.guideline_images() }] : [])
	]);
	let form = $state<HTMLFormElement>();
	/** Problems are pointed out once someone tries to submit, not while they fill the form in */
	let tried = $state(false);

	let missing = $derived({
		subject: subjects.length === 0,
		author: author.trim().length === 0,
		agreement: !agreed
	});

	const [beforeLicense, afterLicense] = m.publish_agree({ license: '\n' }).split('\n');

	const toggle = (list: string[], value: string) =>
		list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

	function submit() {
		tried = true;
		const first = (['subject', 'author', 'agreement'] as const).find((field) => missing[field]);
		if (first) {
			form?.querySelector<HTMLElement>(`[data-field=${first}] :is(input, button)`)?.focus();
			return;
		}
		if (!blocked) onSubmit();
	}
</script>

{#snippet picker(
	name: string,
	placeholder: string,
	options: readonly string[],
	label: (option: string) => string,
	picked: string[],
	pick: (option: string) => void
)}
	{const id = $derived(`publish-${name}`)}
	{const chosen = $derived(picked.map(label).join(', '))}
	<span class={['picker', { empty: !chosen }]}>
		<SelectTrigger
			value={chosen || placeholder}
			ariaLabel={`${name === 'subject' ? m.subject() : m.grade()}: ${chosen || placeholder}`}
			popovertarget={id}
		/>
	</span>
	<SelectMenu {id} label={name === 'subject' ? m.subject() : m.grade()} wide>
		<div class={{ many: options.length > 8 }} style:--rows={Math.ceil(options.length / 2)}>
			{#each options as option (option)}
				<SelectOption multiple selected={picked.includes(option)} onclick={() => pick(option)}>
					{label(option)}
				</SelectOption>
			{/each}
		</div>
	</SelectMenu>
{/snippet}

<form
	bind:this={form}
	class="layout"
	novalidate
	onsubmit={(e) => {
		e.preventDefault();
		submit();
	}}
>
	<section class="preview" aria-label={m.how_it_appears()}>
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
	</section>

	<div class="card">
		<div class="fields">
			<div class={['field', { invalid: tried && missing.subject }]} data-field="subject">
				<span class="name">{m.subject()}</span>
				{@render picker(
					'subject',
					m.need_subject(),
					subjectsByLabel(),
					subjectLabel,
					subjects,
					(subject) => (subjects = toggle(subjects, subject))
				)}
			</div>
			<div class="field">
				<span class="name">{m.grade()}</span>
				{@render picker(
					'grade',
					m.optional(),
					GRADE_ORDER,
					gradeLabel,
					grades,
					(grade) => (grades = toggle(grades, grade))
				)}
			</div>
			<div class={['field', { invalid: tried && missing.author }]} data-field="author">
				<label class="name" for="publish-author">{m.author()}</label>
				<input
					id="publish-author"
					class="text-box"
					type="text"
					autocomplete="name"
					dir="auto"
					aria-required="true"
					aria-invalid={tried && missing.author}
					aria-describedby="publish-author-help"
					bind:value={author}
				/>
				<p id="publish-author-help" class={tried && missing.author ? 'problem' : 'help'}>
					{tried && missing.author ? m.need_author() : m.author_help()}
				</p>
			</div>
			<div class="field">
				<span class="name">{m.language()}</span>
				<ContentLanguageSelect bind:value={lang} id="publish-language" />
			</div>
		</div>

		<section class="rules">
			<h2>{m.library_guidelines()}</h2>
			<ul>
				{#each guidelines as { Icon, label } (label)}
					<li><Icon height="1.25em" width="1.25em" aria-hidden="true" /><span>{label}</span></li>
				{/each}
			</ul>
			<!-- The box and the words tick it, other than the link among them -->
			<div class="agree" data-field="agreement">
				<button
					type="button"
					role="checkbox"
					aria-checked={agreed}
					aria-labelledby="publish-agree"
					onclick={() => (agreed = !agreed)}
				>
					<RegularCheckbox checked={agreed} />
				</button>
				<span id="publish-agree">
					{beforeLicense}<a
						href={licenseUrl(PUBLISHED_LICENSE)}
						target="_blank"
						rel="license external noopener noreferrer">{PUBLISHED_LICENSE}</a
					>{afterLicense}
				</span>
			</div>
			{#if tried && missing.agreement}
				<p class="problem" role="alert">{m.need_agreement()}</p>
			{/if}
		</section>

		{#if blocked ?? publishError}
			<ErrorMessage errorMessage={blocked ?? publishError ?? ''} {fix} />
		{/if}
		<div class="submit">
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
			<p class="help">{m.publish_lede()}</p>
		</div>
	</div>
</form>

<style>
	.layout {
		display: grid;
		grid-template-columns: 19em minmax(0, 1fr);
		gap: 2em;
		align-items: start;
	}

	.preview {
		position: sticky;
		top: calc(var(--safe-top) + 1em);
		display: flex;
		flex-direction: column;
		gap: 1.2em;
	}

	.tile-frame,
	.card {
		border-radius: 0.9em;
		background: var(--surface-raised);
		box-shadow: var(--raised-shadow);
	}

	.tile-frame {
		overflow: hidden;
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: 1.8em;
		padding: 1.6em;
	}

	.fields {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.3em 1.2em;
		align-items: start;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.35em;
		min-width: 0;
	}

	.name,
	h2 {
		margin: 0;
		font-family: var(--main-font);
		font-size: 1em;
		font-weight: 700;
	}

	.picker {
		display: grid;
	}

	.picker.empty :global(.value) {
		color: var(--on-surface-variant);
	}

	/* It says there what is missing */
	.invalid .picker :global(.value) {
		color: var(--danger);
	}

	.picker.empty :global(.value)::first-letter {
		text-transform: uppercase;
	}

	/* In two columns, each read from the top down */
	@media (min-width: 40em) {
		.many {
			display: grid;
			grid-auto-flow: column;
			grid-template-rows: repeat(var(--rows), auto);
			column-gap: 0.6em;
		}
	}

	#publish-author {
		box-sizing: border-box;
		width: 100%;
		padding: 0.35em 0.6em;
		font: inherit;
		line-height: 1.26;
	}

	/* a missing name still shows where the keyboard is: that is where it was just sent */
	.invalid :global(.text-box:not(:focus)) {
		border-color: var(--danger);
	}

	.help,
	.problem {
		margin: 0;
		font-size: 0.85em;
		line-height: 1.4;
	}

	.help {
		color: var(--on-surface-variant);
	}

	.problem {
		color: var(--danger);
	}

	.rules {
		display: flex;
		flex-direction: column;
		gap: 0.9em;
		padding-top: 1.6em;
		border-top: 1px solid color-mix(in srgb, var(--on-surface) 14%, transparent);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6em 1.2em;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: 0.6em;
		line-height: 1.3;
	}

	li span {
		font-size: 0.95em;
	}

	li > :global(svg) {
		flex: none;
		color: var(--on-surface-variant);
	}

	.agree {
		position: relative;
		display: flex;
		gap: 0.6em;
		margin-top: 0.3em;
		line-height: 1.45;
	}

	.agree button {
		appearance: none;
		flex: none;
		display: flex;
		align-items: center;
		height: 1.45em;
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	/* Over the words too */
	.agree button::after {
		content: '';
		position: absolute;
		inset: -0.4em;
		border-radius: 0.5em;
	}

	.agree button:focus-visible {
		outline: none;
	}

	.agree button:focus-visible::after {
		outline: 2px solid var(--on-surface);
	}

	.agree a {
		position: relative;
		z-index: 1;
		color: inherit;
		font-weight: 700;
		white-space: nowrap;
	}

	.submit {
		display: flex;
		align-items: center;
		gap: 0.8em 1.2em;
	}

	.submit .help {
		flex: 1;
	}

	.button {
		flex: none;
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

	@media (max-width: 56em) {
		.layout {
			grid-template-columns: minmax(0, 1fr);
			gap: 1.4em;
		}

		.preview {
			position: static;
			gap: 0.9em;
		}

		/* A compact row, so the form starts on the first screen */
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
	}

	@media (max-width: 40em) {
		.card {
			padding: 1.1em;
			gap: 1.4em;
		}

		.fields,
		ul {
			grid-template-columns: minmax(0, 1fr);
		}

		.rules {
			padding-top: 1.3em;
		}

		.submit {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
