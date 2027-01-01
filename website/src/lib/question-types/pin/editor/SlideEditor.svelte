<script module lang="ts">
	import type { PinSlide as Pin, PinShape as Shape } from '$lib/types';

	/** What a question's target was before it was switched off, for as long as the quiz is open */
	const switchedOff = new WeakMap<Pin, { shape: Shape; points: number }>();
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import PinBoard from '$lib/question-types/pin/shared/PinBoard.svelte';
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import ExplanationField from '$lib/question-types/common/editor/ExplanationField.svelte';
	import SlideEditorLayout from '$lib/question-types/common/editor/SlideEditorLayout.svelte';
	import { isDegenerateShape } from '$lib/question-types/pin/shared/correctness';
	import { asKind, moveShape, resizeShape } from '$lib/question-types/pin/shared/moveShape';
	import { type PinShape, type PinSlide, type PinTool, pinTools } from '$lib/types';
	import Switch from '$lib/ui/Switch.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import AddPicture from '~icons/ui/add-picture';
	import DeleteOutline from '~icons/ui/bin';
	import Gesture from '~icons/ui/free-shape';
	import RadioButtonUnchecked from '~icons/ui/ellipse';
	import SquareOutline from '~icons/ui/rectangle';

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

	/** Draws with another tool from now on, and makes the target there is the same kind. */
	function use(name: PinTool) {
		tool = name;
		if (name === 'Polygon' || !slide.correct_area || name in slide.correct_area) return;
		slide.correct_area = asKind($state.snapshot(slide.correct_area), name);
		lastShape = slide.correct_area;
	}

	/** Goes through the tools as through any group of radio buttons. */
	async function onToolKey(event: KeyboardEvent) {
		const forward = ['ArrowDown', 'ArrowRight'].includes(event.key);
		if (!forward && !['ArrowUp', 'ArrowLeft'].includes(event.key)) return;
		event.preventDefault();
		const group = event.currentTarget;
		const next = pinTools.indexOf(tool) + (forward ? 1 : pinTools.length - 1);
		use(pinTools[next % pinTools.length]);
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
			rich="lines"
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
				{#snippet picture(remove, replace)}
			<div class="canvas">
				<div class="tools">
				{#if scored}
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
									onclick={() => use(name)}
								>
									<Icon height="1.2em" />
								</button>
							{/each}
						</div>
				{/if}
					<!-- About the picture rather than what is drawn on it -->
					<div class="actions">
						<button
							type="button"
							class="action"
							title={m.replace_image()}
							aria-label={m.replace_image()}
							onclick={replace}
						>
							<AddPicture height="1.2em" />
						</button>
						<button type="button" class="action" title={m.remove()} aria-label={m.remove()} onclick={remove}>
							<DeleteOutline height="1.2em" />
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
						hug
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

		{#if slide.media}
			<div class="controls">
				<Switch id="pin_scored" checked={scored} onchange={(on) => setScored(on)}>
					{m.pin_has_target()}
				</Switch>

				{#if !scored}
					<p class="hint">{m.drop_pin_hint()}</p>
				{:else if needsRedraw}
					<p class="warn" data-problem tabindex="-1">{m.no_target()}</p>
				{:else if byKeyboard}
					<p class="hint">{m.pin_keys_hint()}</p>
				{:else if slide.correct_area && !(tool in slide.correct_area)}
					<!-- What is there stays until another is drawn -->
					<p class="hint">{m.pin_draw_hint({ tool: TOOL_LABELS[tool]() })}</p>
				{/if}
				<p id="pin_keys" hidden>{m.pin_keys_hint()}</p>
			</div>
		{/if}
	</div>
	{#if slide.correct_area}
		<ExplanationField bind:value={slide.explanation} />
	{/if}
</SlideEditorLayout>

<style>
	.editor,
	.canvas {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.tools {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.8em;
	}

	.tool-group,
	.actions {
		display: flex;
		align-items: center;
		gap: 0.3em;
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
	.action:focus-visible,
	.board:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.tool.active {
		background: var(--primary);
		border-color: var(--primary);
		color: var(--on-primary);
	}

	/* No box, as it isn't a shape to draw with */
	.action {
		appearance: none;
		font: inherit;
		display: grid;
		place-items: center;
		width: 2.2em;
		height: 2.2em;
		border: none;
		border-radius: 0.45em;
		background: none;
		color: inherit;
		cursor: pointer;
		transition: background var(--quick) var(--ease-out);
	}

	@media (hover: hover) {
		.action:hover {
			background: var(--hover);
		}
	}

	.board {
		--board-max-height: min(48dvh, 24em);
		width: 100%;
		/* The picture has a set width, which would hold the page open as the window narrows */
		contain: inline-size;
		border-radius: 0.5em;
	}

	.controls {
		display: flex;
		flex-direction: column;
		align-items: center;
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
