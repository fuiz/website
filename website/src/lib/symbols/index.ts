import type { Component } from 'svelte';
import type { SVGAttributes } from 'svelte/elements';
import look from '$design/look.json';
import * as m from '$lib/paraglide/messages.js';
import Club from '~icons/symbol/cards-club';
import Diamond from '~icons/symbol/cards-diamond';
import Jack from '~icons/symbol/cards-jack';
import Joker from '~icons/symbol/cards-joker';
import CardKing from '~icons/symbol/cards-king';
import CardQueen from '~icons/symbol/cards-queen';
import Spade from '~icons/symbol/cards-spade';
import Bishop from '~icons/symbol/chess-bishop';
import Board from '~icons/symbol/chess-board';
import Elephant from '~icons/symbol/chess-elephant';
import ChessKing from '~icons/symbol/chess-king';
import Knight from '~icons/symbol/chess-knight';
import Pawn from '~icons/symbol/chess-pawn';
import ChessQueen from '~icons/symbol/chess-queen';
import Rook from '~icons/symbol/chess-rook';
import Blueberry from '~icons/symbol/garden-blueberry';
import Cactus from '~icons/symbol/garden-cactus';
import Carrot from '~icons/symbol/garden-carrot';
import MapleLeaf from '~icons/symbol/garden-maple-leaf';
import Mushroom from '~icons/symbol/garden-mushroom';
import PineTree from '~icons/symbol/garden-pine-tree';
import Strawberry from '~icons/symbol/garden-strawberry';
import Tulip from '~icons/symbol/garden-tulip';
import Circle from '~icons/symbol/shapes-circle';
import Drop from '~icons/symbol/shapes-drop';
import Heart from '~icons/symbol/shapes-heart';
import Lightning from '~icons/symbol/shapes-lightning';
import Moon from '~icons/symbol/shapes-moon';
import Square from '~icons/symbol/shapes-square';
import Star from '~icons/symbol/shapes-star';
import Triangle from '~icons/symbol/shapes-triangle';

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

/** Every symbol there is, by the name of its drawing in `design/symbols`. */
const symbols: Record<string, AnswerSymbol> = {
	'cards-club': { icon: Club, label: m.symbol_card_club },
	'cards-diamond': { icon: Diamond, label: m.symbol_card_diamond },
	'cards-jack': { icon: Jack, label: m.symbol_card_jack },
	'cards-joker': { icon: Joker, label: m.symbol_card_joker },
	'cards-king': { icon: CardKing, label: m.symbol_card_king },
	'cards-queen': { icon: CardQueen, label: m.symbol_card_queen },
	'cards-spade': { icon: Spade, label: m.symbol_card_spade },
	'chess-bishop': { icon: Bishop, label: m.symbol_chess_bishop },
	'chess-board': { icon: Board, label: m.symbol_chess_board },
	'chess-elephant': { icon: Elephant, label: m.symbol_chess_elephant },
	'chess-king': { icon: ChessKing, label: m.symbol_chess_king },
	'chess-knight': { icon: Knight, label: m.symbol_chess_knight },
	'chess-pawn': { icon: Pawn, label: m.symbol_chess_pawn },
	'chess-queen': { icon: ChessQueen, label: m.symbol_chess_queen },
	'chess-rook': { icon: Rook, label: m.symbol_chess_rook },
	'garden-blueberry': { icon: Blueberry, label: m.symbol_blueberries },
	'garden-cactus': { icon: Cactus, label: m.symbol_cactus },
	'garden-carrot': { icon: Carrot, label: m.symbol_carrot },
	'garden-maple-leaf': { icon: MapleLeaf, label: m.symbol_maple_leaf },
	'garden-mushroom': { icon: Mushroom, label: m.symbol_mushroom },
	'garden-pine-tree': { icon: PineTree, label: m.symbol_pine_tree },
	'garden-strawberry': { icon: Strawberry, label: m.symbol_strawberry },
	'garden-tulip': { icon: Tulip, label: m.symbol_tulip },
	'shapes-circle': { icon: Circle, label: m.symbol_circle },
	'shapes-drop': { icon: Drop, label: m.symbol_drop },
	'shapes-heart': { icon: Heart, label: m.symbol_heart },
	'shapes-lightning': { icon: Lightning, label: m.symbol_lightning },
	'shapes-moon': { icon: Moon, label: m.symbol_moon },
	'shapes-square': { icon: Square, label: m.symbol_square },
	'shapes-star': { icon: Star, label: m.symbol_star },
	'shapes-triangle': { icon: Triangle, label: m.symbol_triangle }
};

const setNames = {
	garden: m.symbols_garden,
	shapes: m.symbols_shapes,
	chess: m.symbols_chess,
	cards: m.symbols_cards
};

export type SymbolSetName = keyof typeof setNames;

/**
 * The sets a host can choose from, by the name sent to the game server. The server passes names
 * on without knowing them. Which symbols a set has is in `design/look.json`, for the apps too. A
 * name that has been released has to stay there: games in progress use it.
 */
export const symbolSets = Object.fromEntries(
	look.symbolSets.map((set): [string, SymbolSet] => [
		set.name,
		{
			name: setNames[set.name as SymbolSetName],
			symbols: set.symbols.map((symbol) => symbols[symbol])
		}
	])
) as Record<SymbolSetName, SymbolSet>;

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
