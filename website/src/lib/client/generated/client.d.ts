/* tslint:disable */
/* eslint-disable */
import type { Answer, HostUpdate, PlayerUpdate } from './types';


/**
 * The host's side of a game.
 */
export class HostSession {
    free(): void;
    [Symbol.dispose](): void;
    advanced(): void;
    auto_advance(running: boolean): string;
    end(): string;
    kick(name: string): string;
    lock(locked: boolean): string;
    constructor();
    next(): string | undefined;
    receive(text: string): HostUpdate;
    reconnect(): void;
    request_responses(): string;
    request_team_rosters(): string;
    readonly can_advance: boolean;
    readonly has_results: boolean;
    readonly results_index: number | undefined;
}

/**
 * One player's side of a game.
 */
export class PlayerSession {
    free(): void;
    [Symbol.dispose](): void;
    answer(answer: Answer, now: number): PlayerUpdate;
    choose_name(name: string): PlayerUpdate;
    doubt_answer(now: number): void;
    give_up(): void;
    /**
     * `kept` is the answer that was kept last, if any.
     */
    constructor(code: string, kept?: string | null);
    receive(text: string, now: number): PlayerUpdate;
    reconnect(): void;
    trust_answer(): void;
    readonly has_answered: boolean;
    readonly owes_answer: boolean;
    readonly screen: string;
    readonly settled: boolean;
}

/**
 * Takes someone off the list of wanted teammates.
 */
export function deselect_teammate(name: string): string;

/**
 * Asks the server who is called something like this.
 */
export function search_teammate(query: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_hostsession_free: (a: number, b: number) => void;
    readonly __wbg_playersession_free: (a: number, b: number) => void;
    readonly deselect_teammate: (a: number, b: number, c: number) => void;
    readonly hostsession_advanced: (a: number) => void;
    readonly hostsession_auto_advance: (a: number, b: number, c: number) => void;
    readonly hostsession_can_advance: (a: number) => number;
    readonly hostsession_end: (a: number, b: number) => void;
    readonly hostsession_has_results: (a: number) => number;
    readonly hostsession_kick: (a: number, b: number, c: number, d: number) => void;
    readonly hostsession_lock: (a: number, b: number, c: number) => void;
    readonly hostsession_new: () => number;
    readonly hostsession_next: (a: number, b: number) => void;
    readonly hostsession_receive: (a: number, b: number, c: number) => number;
    readonly hostsession_reconnect: (a: number) => void;
    readonly hostsession_request_responses: (a: number, b: number) => void;
    readonly hostsession_request_team_rosters: (a: number, b: number) => void;
    readonly hostsession_results_index: (a: number) => number;
    readonly playersession_answer: (a: number, b: number, c: number) => number;
    readonly playersession_choose_name: (a: number, b: number, c: number) => number;
    readonly playersession_doubt_answer: (a: number, b: number) => void;
    readonly playersession_give_up: (a: number) => void;
    readonly playersession_has_answered: (a: number) => number;
    readonly playersession_new: (a: number, b: number, c: number, d: number) => number;
    readonly playersession_owes_answer: (a: number) => number;
    readonly playersession_receive: (a: number, b: number, c: number, d: number) => number;
    readonly playersession_reconnect: (a: number) => void;
    readonly playersession_screen: (a: number, b: number) => void;
    readonly playersession_settled: (a: number) => number;
    readonly playersession_trust_answer: (a: number) => void;
    readonly search_teammate: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
