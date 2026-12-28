import * as m from '$lib/paraglide/messages.js';
import type { grades } from '$lib/types';

type Grade = (typeof grades)[number];

/** Grades youngest first, the order people expect to pick from */
export const GRADE_ORDER: readonly Grade[] = [
	'Primary-School',
	'Secondary-School',
	'University',
	'Other'
];

const LABELS: Record<Grade, () => string> = {
	'Primary-School': m.grade_primary,
	'Secondary-School': m.grade_secondary,
	University: m.grade_university,
	Other: m.grade_other
};

/** A grade's name in the site language; grades are stored by their English ids */
export const gradeLabel = (grade: string): string => LABELS[grade as Grade]?.() ?? grade;

/** The names of the grades that say something about who a fuiz is for: "Other" doesn't */
export const namedGrades = (grades: string[]): string[] =>
	grades.filter((grade) => grade !== 'Other').map(gradeLabel);
