import * as m from '$lib/paraglide/messages.js';
import type { QuestionType } from '$lib/types';
import { brainstorm } from './brainstorm/templates';
import type { SlideGroup, SlideTemplate } from './common/slideTemplate';
import { freeText } from './free-text/templates';
import { infoSlide } from './info-slide/templates';
import { multipleChoice } from './multiple-choice/templates';
import { order } from './order/templates';
import { pin } from './pin/templates';
import { poll } from './poll/templates';
import { scale } from './scale/templates';
import { slider } from './slider/templates';
import { typeAnswer } from './type-answer/templates';

/** What can be added of each type. Each group of the picker has them in this order. */
const templates: Record<QuestionType, SlideTemplate[]> = {
	MultipleChoice: multipleChoice,
	TypeAnswer: typeAnswer,
	Slider: slider,
	Poll: poll,
	Scale: scale,
	Pin: pin,
	Order: order,
	FreeText: freeText,
	Brainstorm: brainstorm,
	InfoSlide: infoSlide
};

export const slideTemplates: SlideTemplate[] = Object.values(templates).flat();

export const slideGroups: { group: SlideGroup; label: () => string }[] = [
	{ group: 'test', label: m.group_test_knowledge },
	{ group: 'opinion', label: m.group_collect_opinions },
	{ group: 'present', label: m.group_present_info }
];
