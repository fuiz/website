import type { Component } from 'svelte';
import type { SVGAttributes } from 'svelte/elements';
import * as m from '$lib/paraglide/messages.js';
import Club from '~icons/custom/cards-club';
import Diamond from '~icons/custom/cards-diamond';
import Jack from '~icons/custom/cards-jack';
import Joker from '~icons/custom/cards-joker';
import CardKing from '~icons/custom/cards-king';
import CardQueen from '~icons/custom/cards-queen';
import Spade from '~icons/custom/cards-spade';
import Bishop from '~icons/custom/chess-bishop';
import Board from '~icons/custom/chess-board';
import Elephant from '~icons/custom/chess-elephant';
import ChessKing from '~icons/custom/chess-king';
import Knight from '~icons/custom/chess-knight';
import Pawn from '~icons/custom/chess-pawn';
import ChessQueen from '~icons/custom/chess-queen';
import Rook from '~icons/custom/chess-rook';
import Blueberry from '~icons/custom/garden-blueberry';
import Cactus from '~icons/custom/garden-cactus';
import Carrot from '~icons/custom/garden-carrot';
import MapleLeaf from '~icons/custom/garden-maple-leaf';
import Mushroom from '~icons/custom/garden-mushroom';
import PineTree from '~icons/custom/garden-pine-tree';
import Strawberry from '~icons/custom/garden-strawberry';
import Tulip from '~icons/custom/garden-tulip';
import Circle from '~icons/custom/shapes-circle';
import Drop from '~icons/custom/shapes-drop';
import Heart from '~icons/custom/shapes-heart';
import Lightning from '~icons/custom/shapes-lightning';
import Moon from '~icons/custom/shapes-moon';
import Square from '~icons/custom/shapes-square';
import Star from '~icons/custom/shapes-star';
import Triangle from '~icons/custom/shapes-triangle';

export type AnswerSymbol = {
	icon: Component<SVGAttributes<SVGSVGElement> & { title?: string }>;
	/** Read when shown, not up front: the server renders many languages from one copy of this. */
	label: () => string;
};

export type SymbolSet = {
	name: () => string;
	/** One for each answer colour, in the same order. */
	symbols: readonly AnswerSymbol[];
};

/**
 * The sets a host can choose from, by the name sent to the game server. The
 * server passes names on without knowing them, so a new set only needs adding
 * here. A name that has been released has to stay: games in progress use it.
 *
 * The icons are drawn by `scripts/symbols`, which also holds the rules for them.
 */
export const symbolSets = {
	garden: {
		name: m.symbols_garden,
		symbols: [
			{ icon: Strawberry, label: m.symbol_strawberry },
			{ icon: Blueberry, label: m.symbol_blueberries },
			{ icon: Cactus, label: m.symbol_cactus },
			{ icon: Carrot, label: m.symbol_carrot },
			{ icon: MapleLeaf, label: m.symbol_maple_leaf },
			{ icon: PineTree, label: m.symbol_pine_tree },
			{ icon: Tulip, label: m.symbol_tulip },
			{ icon: Mushroom, label: m.symbol_mushroom }
		]
	},
	shapes: {
		name: m.symbols_shapes,
		symbols: [
			{ icon: Circle, label: m.symbol_circle },
			{ icon: Triangle, label: m.symbol_triangle },
			{ icon: Square, label: m.symbol_square },
			{ icon: Star, label: m.symbol_star },
			{ icon: Heart, label: m.symbol_heart },
			{ icon: Drop, label: m.symbol_drop },
			{ icon: Lightning, label: m.symbol_lightning },
			{ icon: Moon, label: m.symbol_moon }
		]
	},
	chess: {
		name: m.symbols_chess,
		symbols: [
			{ icon: Knight, label: m.symbol_chess_knight },
			{ icon: Rook, label: m.symbol_chess_rook },
			{ icon: Pawn, label: m.symbol_chess_pawn },
			{ icon: ChessQueen, label: m.symbol_chess_queen },
			{ icon: Bishop, label: m.symbol_chess_bishop },
			{ icon: Board, label: m.symbol_chess_board },
			{ icon: ChessKing, label: m.symbol_chess_king },
			{ icon: Elephant, label: m.symbol_chess_elephant }
		]
	},
	cards: {
		name: m.symbols_cards,
		symbols: [
			{ icon: Heart, label: m.symbol_heart },
			{ icon: Spade, label: m.symbol_card_spade },
			{ icon: Club, label: m.symbol_card_club },
			{ icon: Diamond, label: m.symbol_card_diamond },
			{ icon: CardQueen, label: m.symbol_card_queen },
			{ icon: Jack, label: m.symbol_card_jack },
			{ icon: CardKing, label: m.symbol_card_king },
			{ icon: Joker, label: m.symbol_card_joker }
		]
	}
} satisfies Record<string, SymbolSet>;

export type SymbolSetName = keyof typeof symbolSets;

export const DEFAULT_SYMBOL_SET: SymbolSetName = 'garden';

/** The set by that name, or the default for one this version doesn't know. */
export function resolveSymbolSet(name: string | null | undefined): SymbolSet {
	const known = name != null && Object.hasOwn(symbolSets, name);
	return symbolSets[known ? (name as SymbolSetName) : DEFAULT_SYMBOL_SET];
}

/** The symbol for the answer at `index`, starting over after the last one, as the colours do. */
export function symbolFor(set: SymbolSet, index: number): AnswerSymbol {
	return set.symbols[index % set.symbols.length];
}
