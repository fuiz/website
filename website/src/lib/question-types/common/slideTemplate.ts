import type { Component } from 'svelte';
import type { Slide } from '$lib/types';

/**
 * The three families the add-slide picker groups by: questions that have a right
 * answer, questions that just gather what the room thinks, and slides that only
 * present something.
 */
export type SlideGroup = 'test' | 'opinion' | 'present';

export type SlideTemplate = {
	/** Stable key, used for `{#each}` and for tests. */
	key: string;
	group: SlideGroup;
	icon: Component;
	label: () => string;
	description: () => string;
	/** Builds a fresh slide. `id` is the caller's new slide id. */
	create: (id: number) => Slide;
};
