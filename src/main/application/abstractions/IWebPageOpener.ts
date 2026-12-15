export interface IWebPageOpener {
  openWebPage(url: string): Promise<void>;
}
