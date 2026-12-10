export type NewsArea = 'inbox' | 'plan' | 'worksheets' | 'feedback';

export interface IWindow {
  news(area: NewsArea): void;
}
