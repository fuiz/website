<script lang="ts">
	import { tick } from 'svelte';
	import Modal from '$lib/feedback/Modal.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import type { SlideTemplate } from '$lib/question-types/common/slideTemplate';
	import { slideGroups, slideTemplates } from '$lib/question-types/templates';
	import IconButton from '$lib/ui/IconButton.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import Close from '~icons/ui/close';

	let modal = $state<Modal>();
	let types = $state<HTMLElement>();
	let heading = $state('');
	let current = $state<string>();
	let onpick: ((template: SlideTemplate) => void) | undefined;

	/**
	 * Offers every type of question. `now` is the key of the one there already is, if any, and
	 * `start` that of the one the keyboard starts on.
	 */
	export async function open(
		title: string,
		pick: (template: SlideTemplate) => void,
		{ now, start }: { now?: string; start?: string } = {}
	) {
		heading = title;
		onpick = pick;
		current = now;
		await tick();
		modal?.open();
		// Rather than on the button to close it, which comes first
		(
			types?.querySelector<HTMLElement>(`[data-type="${start}"]`) ?? types?.querySelector('button')
		)?.focus({
			preventScroll: true
		});
	}

	/** The arrow keys go to the type beside this one, or to the nearest in the row above or below. */
	function onkeydown(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const all = [...(types?.querySelectorAll('button') ?? [])];
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		if (at === -1) return;
		const from = all[at].getBoundingClientRect();
		const forward = getComputedStyle(all[at]).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
		let next: HTMLElement | undefined;
		if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
			const down = event.key === 'ArrowDown';
			const rows = all
				.map((button) => ({ button, box: button.getBoundingClientRect() }))
				.filter(({ box }) => (down ? box.top >= from.bottom : box.bottom <= from.top));
			const distance = ({ box }: (typeof rows)[number]) =>
				Math.abs(box.top - from.top) * 100 + Math.abs(box.left - from.left);
			next = rows.toSorted((a, b) => distance(a) - distance(b))[0]?.button;
		} else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			next = all[at + (event.key === forward ? 1 : -1)];
		} else return;
		event.preventDefault();
		next?.focus();
	}
</script>

<!-- Close to its edge, as it only just fits a phone -->
<Modal
	bind:this={modal}
	width="min(72em, calc(100vw - var(--safe-x) - 2em))"
	labelledby="type-picker-title"
	--modal-padding="1em"
>
	<div class="head">
		<h2 class="modal-title" id="type-picker-title">{heading}</h2>
		<IconButton alt={m.close()} padding="0.3em" onclick={() => modal?.close()}>
			<Close height="1.3em" width="1.3em" />
		</IconButton>
	</div>
	<!-- Only listens to the types inside -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div bind:this={types} {onkeydown}>
	{#each slideGroups as { group, label } (group)}
		{const templates = $derived(slideTemplates.filter((template) => template.group === group))}
		<section class="group">
			<SectionLabel as="h3" --section-label-margin="0 0 0.4em">{label()}</SectionLabel>
			<div class="slide-types">
				{#each templates as template (template.key)}
					<button
						type="button"
						class={['slide-type', { current: template.key === current }]}
						data-type={template.key}
						aria-current={template.key === current ? 'true' : undefined}
						onclick={() => {
							modal?.close();
							if (template.key !== current) onpick?.(template);
						}}
					>
						<span class="slide-type-icon"><template.icon height="2em" width="2em" /></span>
						<span class="slide-type-body">
							<span class="slide-type-title">{template.label()}</span>
							<span class="slide-type-desc">{template.description()}</span>
						</span>
					</button>
				{/each}
			</div>
		</section>
	{/each}
	</div>
</Modal>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
		margin-bottom: 0.6em;
	}

	.modal-title {
		font-family: var(--alternative-font);
		margin: 0;
		font-size: 1.25em;
	}

	.group + .group {
		margin-top: 1em;
	}

	.slide-types {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(16em, 100%), 1fr));
		gap: 0.4em;
	}

	.slide-type {
		appearance: none;
		font: inherit;
		color: inherit;
		text-align: start;
		background: var(--surface-container-high);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 0.5em;
		padding: 0.6em 0.7em;
		cursor: pointer;
		display: grid;
		grid-template-columns: 2em 1fr;
		gap: 0.8em;
		align-items: center;
		transition: background var(--quick) var(--ease-out);
	}

	@media (hover: hover) {
		.slide-type:hover {
			background: color-mix(in srgb, var(--primary) 14%, var(--surface-container-high));
		}
	}

	.slide-type.current {
		background: var(--selected);
		border-color: var(--primary);
	}

	.slide-type:focus-visible {
		outline: 2px solid var(--primary-ink);
		outline-offset: 1px;
	}

	.slide-type-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		transition: color var(--quick) var(--ease-out);
	}

	.slide-type:where(:focus-visible) .slide-type-icon {
		color: var(--primary-ink);
	}

	@media (hover: hover) {
		.slide-type:where(:hover) .slide-type-icon {
			color: var(--primary-ink);
		}
	}

	.slide-type-title {
		display: block;
		font-family: var(--alternative-font);
		font-weight: 500;
		font-size: 0.95em;
	}

	.slide-type-desc {
		display: block;
		font-size: 0.75em;
		opacity: 0.65;
		line-height: 1.3;
		margin-top: 0.1em;
	}

	.slide-type:where(:focus-visible) .slide-type-desc {
		opacity: 0.85;
	}

	@media (hover: hover) {
		.slide-type:where(:hover) .slide-type-desc {
			opacity: 0.85;
		}
	}

	/* On a phone the drawings say enough for every type to be in view at once. */
	@media (max-width: 36em) {
		.slide-types {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.group + .group {
			margin-top: 0.7em;
		}

		.slide-type {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.15em;
			align-content: center;
			padding: 0.4em 0.15em;
			/* smaller on the narrowest phones, for "Schieberegler" */
			font-size: min(0.8em, 3.7vw);
			line-height: 1.15;
			text-align: center;
			overflow-wrap: break-word;
		}

		.slide-type-desc {
			display: none;
		}
	}
</style>
