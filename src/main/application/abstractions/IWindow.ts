export type NewsArea = 'inbox' | 'plan' | 'worksheets';

export interface IWindow {
  news(area: NewsArea): void;
}
