# Help

How the articles at `/help` are written. They are in English; the names of buttons in them come from the messages, so
those are always as on the screen.

**In one line: the heading says what it is about, and the first sentence under it is the answer.** People don't read
help from top to bottom. They come from a search, look at the headings, read one part and go back to their quiz.

## Shape
| | |
|---|---|
| Title | What the reader wants to do: "Host a game". A noun only for something to look up: "Kinds of questions" |
| Start | The first part, at once. No introduction: it only repeats the parts |
| Description | A sentence in `description`, for the search and for search engines. Not on the page |
| Parts | 3 to 7, in the order things happen. What can go wrong comes last |
| A part | The answer, then at most one picture, then the exceptions |
| Length | Under 350 words. If it is longer, it is two articles |

## Headings
- Name the thing: "Find a saved report", not "Find it again". A heading is also a search result, where nothing around it
  says what "it" is.
- Something to do starts with a verb: "Add an explanation". How something works starts with How, What, Which, When or If, or
  names it: "How a team scores", "Game settings".
- No questions, and only the first letter is a capital.

## Sentences
- At most 20 words, 25 with the long name of a button. One idea each.
- "You" is who makes and hosts the quiz. "Players" are those who answer. In "Join a game" and "Practice alone", "you" is the player.
- Say it as it is now: "Fuiz deletes the names", not "the names will be deleted".
- "It", "they" and "this" stand for something in the same sentence or the one before, never for something in the
  heading or on the other side of a picture.
- Contractions only with "not": can't, don't, doesn't, isn't.
- Numbers are digits and exact, from `limits` where the code has them.
- No please, simply, just, easily; no exclamation marks, praise, tips or jokes. No figures of speech: "a statement that is
  true", not "a statement that holds".
- No above, below, left or right. The page looks different on a phone.

## Things to do
- Where first, then what: "On Your quizzes, press **Import**." The purpose comes first if there is one: "To remove a
  player, press their name."
- One sentence for each thing to press, in order. More than four are two parts.
- Say what happens then, if it is not what anybody would guess.
- One way to do it. A second one only if some people can't use the first.
- **Bold** is a button, a setting or a notice, by its message: `<b>{m.host()}</b>`. Nothing else is bold.

## One word for each thing
| Say | Not |
|---|---|
| quiz | fuiz, kahoot, set |
| player, teammate | participant, user, student |
| game code | number, PIN, ID |
| press; tap only for a place on a picture | click, hit, select |
| right, wrong | correct, incorrect (except in names of buttons) |
| kind of question | type |
| the library | gallery, public quizzes |
| report | results page, statistics |

## Pictures
- A real part of the game, made with its own components, in `<div class="shown" inert>`. Not a screenshot, which is out of
  date after the next change and only in one language.
- Only the part that the text is about. One is enough.
- The same quiz (the planets, the animals) and the same players as on the main page.
- Nothing is only in a picture: the search and screen readers skip it.

## Say it once
Something is explained in one article, and the others link to it. The words of a link say where it goes, never "here".

## Question marks around the site
`HelpTip.svelte` is a question mark beside a setting, which opens a sentence or two and, if there is more to say, a link.
- Only where the name doesn't explain itself. Teams has one, Leaderboard doesn't. On every row they are only noise.
- Never for something people have to know to go on: that is written on the page.
- At most two sentences, from the message that the article uses too: `{m.help_teams({}, { locale: 'en' })}`. So the two
  can't say different things, and the question mark speaks all 13 languages.
- The link names the article ("How teams work"), not "Learn more".
- Not on a screen a class is looking at.

Where somebody is stuck, the link stands there in words, without a question mark: after a wrong game code, and under the
template for Excel.

## Writing a new one
1. Is it a part of an article that exists? Then add it there.
2. Look up in the code what really happens, with every exception. Most mistakes here were things that seemed obvious.
3. Make the folder `src/routes/[[locale]]/help/<slug>` with a `+page.svelte` like the others. Every `<h2>` has an `id` that says
   the same as the heading.
4. Add it to `topics.ts`, with an icon and the `words` people would search for that aren't in the title.
5. Anything in `{}` that isn't a message has to be in `src/lib/server/help.ts` too, for the search. The build stops if it isn't.
6. Read only the headings, then only the first sentences. Both have to make sense alone.
7. Run `bun test ./tests/help.test.ts`. It checks length, headings, forbidden words and links.

If a button is renamed, the text follows by itself. If what it does changes, the article has to be changed with it.

## Where this comes from
- Google: [procedures](https://developers.google.com/style/procedures), [headings](https://developers.google.com/style/headings), [tone](https://developers.google.com/style/tone)
- Microsoft: [step-by-step instructions](https://learn.microsoft.com/en-us/style-guide/procedures-instructions/writing-step-by-step-instructions), [scannable content](https://learn.microsoft.com/en-us/style-guide/scannable-content/)
- GOV.UK: [clear language](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/), [clear structure](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-structure/)
- Nielsen Norman Group: [help and documentation](https://www.nngroup.com/articles/help-and-documentation/), [how people read on the web](https://www.nngroup.com/articles/how-users-read-on-the-web/)
- [Diátaxis](https://diataxis.fr/how-to-guides/) on how-to guides, [Mailchimp](https://styleguide.mailchimp.com/writing-educational-content/) on educational content

Where we don't follow them: Google and Microsoft number the steps. Ours are two or three presses, which read better as
sentences, and a page full of numbers looks like a form.
