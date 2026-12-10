type WithChoices = { kind: string; choices?: string[] };

export function shuffleChoices<T extends WithChoices>(task: T, random: () => number = Math.random): T {
  if (task.kind !== 'choice' || !task.choices || task.choices.length < 2) return task;
  const choices = [...task.choices];
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { ...task, choices };
}
