<script lang="ts">
	import Formatted from './Formatted.svelte';
	import Maths from './Maths.svelte';
	import { type Piece, piecesOf } from './markup';

	/** A text of the quiz with its marks turned into bold, code and maths. */
	let {
		text,
		pieces = piecesOf(text),
		compact = false
	}: {
		text: string;
		pieces?: Piece[];
		/** Whether code of several lines has to run on with the rest, where there is only a line. */
		compact?: boolean;
	} = $props();

	const isBlock = (piece?: Piece) => piece?.kind === 'code' && piece.isBlock && !compact;

	/** Without the new lines beside code, which is on lines of its own anyway */
	function wordsOf(text: string, i: number) {
		// Written right after a word, it would run into it
		if (
			compact &&
			pieces[i + 1]?.kind === 'code' &&
			(pieces[i + 1] as { isBlock: boolean }).isBlock
		)
			return `${text} `;
		const start = isBlock(pieces[i - 1]) ? text.replace(/^ *\n/, '') : text;
		return isBlock(pieces[i + 1]) ? start.replace(/\n *$/, '') : start;
	}
</script>

<!-- On one line each, as any space between them would show -->
{#each pieces as piece, i (i)}{#if piece.kind === 'text'}{wordsOf(piece.text, i)}{:else if piece.kind === 'bold'}<strong
			><Formatted text="" pieces={piece.pieces} {compact} /></strong
		>{:else if piece.kind === 'maths'}<Maths latex={piece.text} />{:else}<code
			class={{ block: isBlock(piece) }}
			dir="ltr">{piece.text}</code
		>{/if}{/each}

<style>
	strong {
		font-weight: 800;
	}

	/* A ground in the colour of the text, which may be on any: a page, a card or an answer. */
	code {
		padding: 0.05em 0.3em;
		border-radius: 0.3em;
		background: color-mix(in srgb, currentColor 12%, transparent);
		font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, 'DejaVu Sans Mono', monospace;
		font-size: 0.9em;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}

	.block {
		display: block;
		width: fit-content;
		max-width: 100%;
		box-sizing: border-box;
		margin: 0.3em auto;
		padding: 0.5em 0.7em;
		border-radius: 0.5em;
		font-weight: 400;
		line-height: 1.35;
		text-align: start;
		text-wrap: wrap;
		white-space: pre-wrap;
		tab-size: 4;
	}
</style>
