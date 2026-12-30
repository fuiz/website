<script module lang="ts">
	import type { PinSlide as Pin, PinShape as Shape } from '$lib/types';

	/** What a question's target was before it was switched off, for as long as the quiz is open */
	const switchedOff = new WeakMap<Pin, { shape: Shape; points: number }>();
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import PinBoard from '$lib/game/PinBoard.svelte';
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import SlideEditorLayout from '$lib/question-types/editor/SlideEditorLayout.svelte';
	import { isDegenerateShape } from '$lib/question-types/pin/shared/correctness';
	import { type PinShape, type PinSlide, type PinTool, pinTools } from '$lib/types';
	import Switch from '$lib/ui/Switch.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import DeleteOutline from '~icons/ui/bin';
	import Gesture from '~icons/ui/free-shape';
	import RadioButtonUnchecked from '~icons/ui/ellipse';
	import Refresh from '~icons/ui/refresh';
	import SquareOutline from '~icons/ui/rectangle';
	import { moveShape, resizeShape } from './moveShape';

	let {
		slide = $bindable()
	}: {
		slide: PinSlide;
	} = $props();

	const TOOL_ICONS = {
		Rectangle: SquareOutline,
		Ellipse: RadioButtonUnchecked,
		Polygon: Gesture
	} as const;

	const TOOL_LABELS: Record<PinTool, () => string> = {
		Rectangle: m.tool_rectangle,
		Ellipse: m.tool_ellipse,
		Polygon: m.tool_freehand
	};

	/** The default target: an ellipse over the middle of the picture. */
	function defaultShape(): PinShape {
		return { Ellipse: { center: { x: 0.5, y: 0.5 }, radius_x: 0.15, radius_y: 0.2 } };
	}

	const before = switchedOff.get(slide);

	/** The shape there is already is the one to go on with */
	const first = slide.correct_area ?? before?.shape ?? defaultShape();
	let tool = $state<PinTool>(pinTools.find((name) => name in first) ?? 'Ellipse');

	/** Whether the keyboard is on the target, which then says what the keys do */
	let byKeyboard = $state(false);

	/** Arrow keys move the target, or with Shift make it wider or higher. */
	function onBoardKey(event: KeyboardEvent) {
		if (!slide.correct_area || event.ctrlKey || event.metaKey || event.altKey) return;
		const by = 0.02;
		const step = {
			ArrowLeft: [-by, 0],
			ArrowRight: [by, 0],
			ArrowUp: [0, -by],
			ArrowDown: [0, by]
		}[event.key];
		if (!step) return;
		event.preventDefault();
		const shape = $state.snapshot(slide.correct_area);
		// Up makes it higher, as right makes it wider
		slide.correct_area = event.shiftKey
			? resizeShape(shape, step[0], -step[1])
			: moveShape(shape, step[0], step[1]);
		lastShape = slide.correct_area;
	}

	/** Goes through the tools as through any group of radio buttons. */
	async function onToolKey(event: KeyboardEvent) {
		const forward = ['ArrowDown', 'ArrowRight'].includes(event.key);
		if (!forward && !['ArrowUp', 'ArrowLeft'].includes(event.key)) return;
		event.preventDefault();
		const group = event.currentTarget;
		const next = pinTools.indexOf(tool) + (forward ? 1 : pinTools.length - 1);
		tool = pinTools[next % pinTools.length];
		await tick();
		if (group instanceof HTMLElement) {
			group.querySelector<HTMLElement>('[aria-checked=true]')?.focus();
		}
	}

	// Remembered so toggling scoring off and back on restores the author's work
	// rather than dropping a fresh blob in the middle of the image.
	let lastShape = $state<PinShape>(first);

	/** The same for what it was worth */
	let lastPoints = slide.points_awarded || before?.points || limits.fuiz.pin.pointsAwarded;

	let scored = $derived(slide.correct_area != null);
	let needsRedraw = $derived(scored && isDegenerateShape(slide.correct_area));

	function setScored(on: boolean) {
		if (on) {
			slide.correct_area = structuredClone($state.snapshot(lastShape));
			slide.points_awarded = lastPoints;
		} else {
			if (slide.correct_area) lastShape = structuredClone($state.snapshot(slide.correct_area));
			slide.correct_area = null;
			// Nothing can be right, so nothing can be scored.
			lastPoints = slide.points_awarded || lastPoints;
			slide.points_awarded = 0;
			switchedOff.set(slide, { shape: $state.snapshot(lastShape), points: lastPoints });
		}
	}
</script>

<SlideEditorLayout>
	{#snippet media()}
		{#if !slide.media}
			<MediaChooser bind:media={slide.media} />
		{/if}
	{/snippet}
	{#snippet title()}
		<Textarea
			bind:value={slide.title}
			placeholder={m.question_text()}
			id="question_title"
			centered
			required={false}
			disabled={false}
			maxLength={limits.fuiz.pin.maxTitleLength}
		/>
	{/snippet}

	<div class="editor">
		{#if slide.media}
			<!-- The one picture on the page: it is both what players see and what the target is
			     drawn on. -->
			<MediaChooser bind:media={slide.media}>
				{#snippet picture(remove)}
			<div class="canvas">
				<div class="tools">
				{#if scored}
					<!-- The tool rail sits beside the picture, as in the reference
					     editors: pick a shape, then drag it out over the image. -->
						<div
							class="tool-group"
							role="radiogroup"
							tabindex="-1"
							aria-label={m.correct_area()}
							onkeydown={onToolKey}
						>
							{#each pinTools as name (name)}
								{const Icon = $derived(TOOL_ICONS[name])}
								<button
									type="button"
									class={['tool', { active: tool === name }]}
									role="radio"
									aria-checked={tool === name}
									tabindex={tool === name ? 0 : -1}
									title={TOOL_LABELS[name]()}
									aria-label={TOOL_LABELS[name]()}
									onclick={() => (tool = name)}
								>
									<Icon height="1.2em" />
								</button>
							{/each}
						</div>
				{/if}
						<!-- Actions rather than more ways to draw, so they sit outside the
						     radio group and are styled as such. -->
						<div class={['actions', { divided: scored }]}>
							{#if scored}
							<button
								type="button"
								class="reset"
								title={m.reset_area()}
								aria-label={m.reset_area()}
								onclick={() => (slide.correct_area = defaultShape())}
							>
								<Refresh height="1.1em" />
							</button>
							{/if}
							<button type="button" class="reset" title={m.remove()} aria-label={m.remove()} onclick={remove}>
								<DeleteOutline height="1.1em" />
							</button>
						</div>
					</div>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="board"
					role={scored ? 'group' : undefined}
					aria-label={scored ? m.correct_area() : undefined}
					aria-describedby={scored ? 'pin_keys' : undefined}
					tabindex={scored ? 0 : undefined}
					onkeydown={onBoardKey}
					onfocus={(event) => (byKeyboard = event.currentTarget.matches(':focus-visible'))}
					onblur={() => (byKeyboard = false)}
				>
					<PinBoard
						media={slide.media}
						shape={slide.correct_area ?? undefined}
						showShape={scored}
						tool={scored ? tool : undefined}
						ondraw={(drawn) => {
							slide.correct_area = drawn;
							lastShape = drawn;
						}}
					/>
				</div>
			</div>
				{/snippet}
			</MediaChooser>
		{:else}
			<p class="warn" data-problem tabindex="-1">{m.no_media()}</p>
		{/if}

		<div class="controls">
			<Switch id="pin_scored" checked={scored} onchange={(on) => setScored(on)}>
				{m.pin_has_target()}
			</Switch>

			{#if !scored}
				<p class="hint">{m.drop_pin_hint()}</p>
			{:else if needsRedraw}
				<p class="warn" data-problem tabindex="-1">{m.no_target()}</p>
			{:else if slide.media}
				<p class="hint">
					{byKeyboard ? m.pin_keys_hint() : m.pin_draw_hint({ tool: TOOL_LABELS[tool]() })}
				</p>
				<p id="pin_keys" hidden>{m.pin_keys_hint()}</p>
			{/if}
		</div>
	</div>
</SlideEditorLayout>

<style>
	.editor {
		width: 100%;
		max-width: 40em;
		display: flex;
		flex-direction: column;
		gap: 0.7em;
		margin-bottom: 0.5em;
	}

	.canvas {
		display: flex;
		gap: 0.5em;
		align-items: stretch;
		height: 22em;
		max-height: 55vh;
	}

	/* Tools above the picture on a phone, which then gets the full width. */
	@media (max-width: 36em) {
		.canvas {
			flex-direction: column;
			height: auto;
			max-height: none;
		}

		.canvas .tools,
		.canvas .tool-group {
			flex-direction: row;
		}

		.canvas .actions {
			flex: 1;
			flex-direction: row;
			justify-content: flex-end;
		}

		.canvas .actions.divided {
			border: none;
			margin: 0;
			padding: 0;
		}

		.canvas .board {
			flex: none;
			height: min(68vw, 55vh);
		}
	}

	.tools {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
		flex: none;
		align-items: stretch;
	}

	.tool-group {
		display: flex;
		flex-direction: column;
		gap: 0.3em;
	}

	.actions {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2em;
	}

	.actions.divided {
		border-top: 1px solid var(--outline);
		margin-top: 0.15em;
		padding-top: 0.4em;
	}

	.tool {
		appearance: none;
		font: inherit;
		color: inherit;
		display: grid;
		place-items: center;
		width: 2.2em;
		height: 2.2em;
		border-radius: 0.45em;
		border: 1px solid var(--outline);
		background: var(--surface);
		cursor: pointer;
		transition:
			border-color var(--quick) var(--ease-out),
			background var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	.tool:where(:focus-visible) {
		border-color: var(--primary);
		color: var(--primary-ink);
	}

	@media (hover: hover) {
		.tool:where(:hover) {
			border-color: var(--primary);
			color: var(--primary-ink);
		}
	}

	.tool:focus-visible,
	.reset:focus-visible,
	.board:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.tool.active {
		background: var(--primary);
		border-color: var(--primary);
		color: var(--on-primary);
	}

	/* Deliberately not a `.tool`: no box, no selected state, quieter by default,
	   so it never reads as a shape you could be drawing with. */
	.reset {
		appearance: none;
		font: inherit;
		display: grid;
		place-items: center;
		width: 2.2em;
		height: 1.8em;
		border: none;
		border-radius: 0.4em;
		background: none;
		color: inherit;
		opacity: 0.7;
		cursor: pointer;
		transition:
			opacity var(--quick) var(--ease-out),
			background var(--quick) var(--ease-out),
			color var(--quick) var(--ease-out);
	}

	.reset:where(:focus-visible) {
		opacity: 1;
		color: var(--primary-ink);
		background: color-mix(in srgb, var(--primary) 10%, transparent);
	}

	@media (hover: hover) {
		.reset:where(:hover) {
			opacity: 1;
			color: var(--primary-ink);
			background: color-mix(in srgb, var(--primary) 10%, transparent);
		}
	}

	.board {
		flex: 1;
		min-width: 0;
		/* The picture has a set width, which would hold the page open as the window narrows */
		contain: inline-size;
		border-radius: 0.5em;
	}

	.controls {
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	.hint,
	.warn {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
	}

	.hint {
		opacity: 0.7;
	}

	.warn {
		color: var(--danger);
		outline: none;
		font-weight: 600;
	}
</style>
