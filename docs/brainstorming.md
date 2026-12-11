# Brainstorming Ibis Studio

> **Historical document.** Purpose: the first collection of ideas for the app, from before it was built (then called Ibis Studio). · Status: not maintained, kept for the record. · Date: 2026-11-29.

Here we collect ideas for the app. In a brainstorm there are no wrong ideas: write everything down first, sort it out later.

## Who uses the app?

- Levin (11 years old)
- Dad
-

## What should the app be able to do?

Write down everything that comes to mind, even crazy ideas.

- I want to practise for specific subjects:
    - French
    - Maths
    - English
    - NMG (Natur Mensch Geschichte, nature, people and history)
    - German
- I want to be able to add a new subject when I need one
- I want to be able to practise for tests and the Gymnasium entrance exam
- I want to manage my dates for tests and homework
- I want to make practice plans together with the agent in the app, across all dates and subjects, so that my time is used best and it does not get too much for me
- I want to be able to upload class material for the subjects and tests
- I want the app to be able to make targeted exercises for me
- I want the app to find my weak spots and help me get better at them
- I want a targeted difficulty system, so that when I get better, I get harder tasks
- I want a little bit of gamification in it
- I want the agent to notice when I do not understand something and to explain it in a way that fits my age
- I want to be able to ask the agent questions myself in a mini chat
- I want to be able to give the app to my friends, who may have a different age, a different school and different goals
- I also want to print worksheets and scan them in again (like in the Lernstation), and the filled-in worksheets are counted directly in the plan and status
- with a parents' area protected by a password. Children are created by the parents

## What should I see when I open the app?

- An overview of my current curriculum, status and dates (like in Schabi)

## What did I like about the Lernstation?

- Design
-

## What bothered me about the Lernstation?

-
-

## What should the app look like?

Colours, pictures, a mascot (an ibis?), names of the screens …

- A design system similar to the Lernstation
- The worksheets should also look like the ones from the Lernstation

## What should Claude help with?

- Read photos of worksheets, read in new words, make worksheets …
- Guide me directly through the exercises
- Explain things and answer questions
- Give tips
- The workbooks sometimes have graphical exercises in them. Claude should take over these graphics and be able to render them directly in the app

## What must the app never do?

-
-

## Feedback on the prototype

What we changed after trying it out (newest first):

- **Describe an avatar:** You describe a profile picture in words, and Ibis draws three suggestions. In the prototype, Ibis recognises key words (animal, colour, accessory, place). In the real app, Claude draws.
- **More avatars:** Animals, ninja, pirates and other, 66 in total. There are no real characters from Naruto and One Piece, because they belong to their artists (copyright). You can upload characters you drew yourself as a photo.
- **«Wer lernt?» (Who is learning?) and profile merged:** At the bottom left there is now only one button with a picture and nickname. One click opens the menu for switching and editing.
- **Profile with picture and nickname:** Your own photo or an avatar, plus nickname, age, class and goal.
- **Stars instead of feathers:** You get stars ⭐ for correct answers.

## Questions we still need to answer

-
-

## Sketches

Photos of your drawings go here (e.g. `docs/skizzen/startseite.jpg`).

-

## Technical

- should have skills like /tutor and /math-skill built in
- should be an Electron app
- should integrate Claude Code like Magpie
- the data is stored in a structured way under ~/.ibis-studio
