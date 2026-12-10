// IWindow.ts – What the main process tells the window: data changed (it loads again), Ibis' panel, a page to open.
export type NewsArea = 'inbox' | 'plan' | 'worksheets';

export interface IWindow {
  news(area: NewsArea): void;
}
