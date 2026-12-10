# ADR-012: One mission per subject, exams are stages

## Status

Accepted

## Context

The `teach` skill starts from a mission: why someone learns and how they will notice that it works. Everything it teaches is measured against it. In Ibis a child has subjects, topics in each subject and goals (exams and plans without an exam). It was open where the mission belongs.

We looked at four places:

- **The child.** One mission for everything is too wide to steer a lesson in French and one in maths.
- **A goal.** An exam is over after its date, and a plan without an exam is optional; a mission must outlive both.
- **A topic.** Topics are chapters; a mission per chapter would be asked again every few weeks and says nothing about why.
- **The active goals as the mission.** It needs no new data, but it answers "what comes next", not "why", and it is empty when no exam is planned.

## Decision

We will give each subject at most one mission, in the `teach` format: why, what success looks like, the frame and what is not important now. Exams are stages on the way, not missions.

The frame is not stored twice: minutes per day, free days and the textbook come from the profile and the subject; the mission keeps only extra lines such as "Gymiprüfung im März".

The mission is optional. When it is missing, Ibis asks three short questions and proposes one; the child confirms it or says "Später" and practises anyway. It changes only on a proposal of Ibis that the child confirms, or by the parents, and each change of an existing mission writes a learning record of the kind "mission changed".

## Consequences

- Ibis can measure each subject against one short text that does not end with an exam.
- `Profile.goal` was a free text about the child that looked like a mission; it is renamed `about` («Über mich») so nobody mistakes it for one.
- An exam keeps its own scope and aim later, without touching the mission.
- A subject without a mission works as before.
