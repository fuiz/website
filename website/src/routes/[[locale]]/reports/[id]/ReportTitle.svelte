<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import * as m from '$lib/paraglide/messages.js';
	import {
		type InternalReport,
		loadDatabase,
		loadLocalOnly,
		type ReportId,
		updateReport
	} from '$lib/storage';
	import Textbox from '$lib/ui/Textbox.svelte';
	import { debounce } from '$lib/util';
	import Edit from '~icons/ui/pencil';

	let {
		id,
		report,
		title = $bindable()
	}: { id: ReportId; report: InternalReport; title: string } = $props();

	// The stored record is tracked here so each save builds on the version it produced;
	// the prop is only ever the starting point, so the initial read is deliberate.
	let current = untrack(() => report);
	// Kept here at once, and in the backup when the network has said whether there is one
	const local = loadLocalOnly();
	const backup = loadDatabase();
	// said where they are used; without this they would also count as unhandled
	local.catch(() => {});
	backup.catch(() => {});

	/** One save at a time, or two would build on the same version. */
	let saving: Promise<void> = Promise.resolve();

	async function save() {
		if (title === current.title) return;
		try {
			const updated = await updateReport(id, { ...current, title }, await local);
			current = updated;
			failed = false;
			backup
				.then(({ remote }) => remote?.updateReport(updated.uniqueId, updated))
				.catch((error) => console.error('Failed to back up', error));
		} catch (error) {
			console.error('Failed to rename report', error);
			failed = true;
		}
	}

	let failed = $state(false);

	const persist = debounce(() => {
		saving = saving.then(save);
	}, 600);

	$effect(() => {
		// Read `title` so the effect re-runs on every keystroke.
		void title;
		persist();
	});

	// leaving straight after typing still keeps the name, and before the next page reads it
	beforeNavigate(persist.flush);
	onDestroy(persist.flush);
</script>

<svelte:window onpagehide={persist.flush} />

<!-- The pencil also leads to the field -->
<label class="title-row" data-transition="title">
	<Textbox
		bind:value={title}
		placeholder={m.report_name()}
		label={m.report_name()}
		centered={false}
		padding="0.2em 0.1em"
		maxLength={100}
	/>
	<Edit height="0.75em" width="0.75em" aria-hidden="true" />
</label>
{#if failed}
	<p class="failed" role="alert">{m.save_report_failed()}</p>
{/if}

<style>
	.title-row {
		display: flex;
		align-items: flex-start;
		gap: 0.3em;
		cursor: text;
	}

	/* As wide as what is in it, with the pencil right after */
	.title-row :global(textarea) {
		width: auto;
		overflow: hidden;
		margin-block: -0.2em;
		min-width: 0;
		max-width: 100%;
	}

	.title-row :global(svg) {
		flex: none;
		opacity: 0.6;
		/* Centred on the title's first line */
		margin-top: 0.225em;
	}

	.failed {
		margin: 0;
		font-family: var(--main-font, inherit);
		font-size: 0.6em;
		font-weight: 400;
		color: var(--danger);
	}

	@media print {
		.title-row :global(svg) {
			display: none;
		}
	}
</style>
