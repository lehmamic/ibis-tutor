const WAIT_FOR_FOCUS_MS = 3000;

const ROUTE_ATTRIBUTE = 'data-route';

export const routeMark = (route: string) => ({ [ROUTE_ATTRIBUTE]: route });

const scrollTo = (element: Element) => element.scrollIntoView({ behavior: 'smooth', block: 'center' });

// Why: the route mark keeps it from scrolling to the same id on the page that is still shown before the new route renders.
export function scrollToFocus(route: string, id: string): void {
  const selector = `[${ROUTE_ATTRIBUTE}="${CSS.escape(route)}"] [data-focus="${CSS.escape(id)}"]`;
  const present = document.querySelector(selector);
  if (present) {
    scrollTo(present);
    return;
  }
  const observer = new MutationObserver(() => {
    const element = document.querySelector(selector);
    if (!element) return;
    stop();
    scrollTo(element);
  });
  const timer = setTimeout(() => stop(), WAIT_FOR_FOCUS_MS);
  function stop() {
    observer.disconnect();
    clearTimeout(timer);
  }
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [ROUTE_ATTRIBUTE, 'data-focus'],
  });
}
