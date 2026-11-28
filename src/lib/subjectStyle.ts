import type { Component } from 'svelte';
import BusinessCenter from '~icons/material-symbols/business-center';
import Calculate from '~icons/material-symbols/calculate';
import Celebration from '~icons/material-symbols/celebration';
import Computer from '~icons/material-symbols/computer';
import Diversity3 from '~icons/material-symbols/diversity-3';
import Gavel from '~icons/material-symbols/gavel';
import Groups from '~icons/material-symbols/groups';
import HistoryEdu from '~icons/material-symbols/history-edu';
import Lightbulb from '~icons/material-symbols/lightbulb';
import MenuBook from '~icons/material-symbols/menu-book';
import MusicNote from '~icons/material-symbols/music-note';
import Palette from '~icons/material-symbols/palette';
import Payments from '~icons/material-symbols/payments';
import Public from '~icons/material-symbols/public';
import Quiz from '~icons/material-symbols/quiz';
import Science from '~icons/material-symbols/science';
import TheaterComedy from '~icons/material-symbols/theater-comedy';
import Translate from '~icons/material-symbols/translate';
import type { subjects } from './types';

/** A hue (OKLCH degrees) and an icon per subject, for fuizzes without a picture */
export type SubjectStyle = { hue: number; icon: Component };

const STYLES: Record<(typeof subjects)[number], SubjectStyle> = {
	Art: { hue: 330, icon: Palette },
	Business: { hue: 220, icon: BusinessCenter },
	'Computer Science': { hue: 200, icon: Computer },
	'Culture and Traditions': { hue: 20, icon: TheaterComedy },
	'English Language Arts': { hue: 280, icon: MenuBook },
	Finance: { hue: 150, icon: Payments },
	'General Knowledge': { hue: 70, icon: Lightbulb },
	Geography: { hue: 175, icon: Public },
	History: { hue: 40, icon: HistoryEdu },
	Languages: { hue: 300, icon: Translate },
	Law: { hue: 250, icon: Gavel },
	Math: { hue: 265, icon: Calculate },
	Music: { hue: 350, icon: MusicNote },
	Science: { hue: 140, icon: Science },
	Seasonal: { hue: 10, icon: Celebration },
	'Social Emotional Learning': { hue: 0, icon: Diversity3 },
	'Social Studies': { hue: 95, icon: Groups },
	Trivia: { hue: 230, icon: Quiz }
};

const FALLBACK: SubjectStyle = { hue: 210, icon: Quiz };

export const subjectStyle = (subject: string | undefined): SubjectStyle =>
	(subject && STYLES[subject as keyof typeof STYLES]) || FALLBACK;
