import { on } from 'svelte/events';
import { gameSocketUrl } from '$lib/addresses';
import {
	type Condition,
	ConnectionSession,
	type Happened,
	loadClient,
	type Past,
	Role,
	type Side,
	type Step
} from '$lib/client';
import * as m from '$lib/paraglide/messages.js';
import { remembered } from '$lib/remembered';
import { checkGame } from './connection';
import { startOver } from './startOver';

/** What to say when the page or the server is too old for the other. */
export const outdatedProblem = (side: Side) =>
	side === 'App' ? m.page_outdated() : m.server_outdated();

/** Where the server's name for this player or host is remembered. */
export const idKey = (code: string, role: Role) => code + (role === Role.Host ? '_host' : '_play');

export type LiveGame = {
	code: string;
	role: Role;
	/** What this browser has of the game from before. */
	past: Past;
	/** Takes in what the server said, which the update from that has to `tell` of. */
	receive: (text: string) => void;
	/** How the connection is from now on. */
	show: (condition: Condition) => void;
	/** There is no following the game in this browser. */
	failed: (problem: string) => void;
	/** A connection is being opened. What was sent over the last one may not have arrived. */
	opening?: () => void;
	/** Sends something that the server always replies to. */
	checkIn?: () => void;
	/** An answer given just now may never have arrived. */
	doubtAnswer?: () => void;
};

export type LiveConnection = ReturnType<typeof connect>;

/**
 * Connects to a game, and stays connected. When to wait, to try again and to give up is decided
 * in client/src/connection.rs, for other apps to do the same. This does what it says.
 */
export function connect(game: LiveGame) {
	const key = idKey(game.code, game.role);
	const openedAt = Date.now();
	let socket: WebSocket | undefined;
	let session: ConnectionSession | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asking = 0;
	let stopped = false;

	/** What happened before the client was there to understand it. */
	const early: (() => void)[] = [];

	function whenReady(act: () => void) {
		if (stopped) return;
		if (session) act();
		else early.push(act);
	}

	function tell(what: Happened) {
		whenReady(() => {
			if (!session) return;
			const { steps, wake_in } = session.tell(what, Date.now());
			clearTimeout(timer);
			if (wake_in !== null) timer = setTimeout(() => tell('Wake'), wake_in);
			for (const step of steps) take(step);
		});
	}

	function take(step: Step) {
		if (step === 'Open') open();
		else if (step === 'Close') close();
		else if (step === 'AskStatus') askStatus();
		else if (step === 'CheckIn') game.checkIn?.();
		else if (step === 'DoubtAnswer') game.doubtAnswer?.();
		else show(step.Show.condition);
	}

	function show(condition: Condition) {
		game.show(condition);
		// The site is newer than this page is, unless it isn't updated yet
		if (
			typeof condition === 'object' &&
			'Outdated' in condition &&
			condition.Outdated.side === 'App'
		) {
			startOver(() => !stopped);
		}
	}

	function open() {
		close();
		game.opening?.();
		const id = remembered.get(key);
		const opened = new WebSocket(gameSocketUrl(game.code, id ?? 'none'));
		socket = opened;
		opened.addEventListener('open', () => {
			opened.send(JSON.stringify({ Ghost: id === undefined ? 'DemandId' : { ClaimId: id } }));
		});
		// One that was closed here may still have something to say, which is no longer of use.
		opened.addEventListener('message', ({ data }) =>
			whenReady(() => {
				if (socket === opened) game.receive(data);
			})
		);
		opened.addEventListener('close', ({ code }) =>
			whenReady(() => {
				if (socket === opened) tell({ Closed: { code } });
			})
		);
	}

	function close() {
		socket?.close();
		socket = undefined;
	}

	async function askStatus() {
		const asked = ++asking;
		const status = await checkGame(game.code);
		if (asked === asking) tell({ Answered: { status } });
	}

	const unlisten = [
		on(window, 'online', () => tell('Online')),
		on(window, 'offline', () => tell('Offline')),
		on(document, 'visibilitychange', tellVisibility)
	];
	function tellVisibility() {
		tell(document.visibilityState === 'hidden' ? 'Hidden' : 'Shown');
	}

	function stop() {
		stopped = true;
		clearTimeout(timer);
		for (const stopListening of unlisten) stopListening();
		close();
	}

	// The client takes a slow phone a while to get, and connecting needn't wait for it.
	open();
	if (document.visibilityState === 'hidden') tell('Hidden');
	loadClient().then((loaded) => {
		if (stopped) return;
		if (loaded !== 'ready') {
			stop();
			game.failed(loaded === 'unsupported' ? m.cannot_run_game() : m.cannot_connect());
			return;
		}
		session = new ConnectionSession(game.role, game.past, openedAt);
		for (const act of early) act();
		tell('Wake');
	});

	return {
		/** Says whether it was sent, which it isn't while there is no connection. */
		send(data: string): boolean {
			const current = socket;
			if (current?.readyState === WebSocket.CONNECTING) {
				current.addEventListener('open', () => current.send(data), { once: true });
				return true;
			}
			if (current?.readyState !== WebSocket.OPEN) return false;
			current.send(data);
			return true;
		},

		/** What happened in the game, as its updates say, or with this tab. */
		tell,

		stop
	};
}
