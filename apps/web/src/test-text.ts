/**
 * A text matcher for Testing Library that reads an element's whole text, across the bold figures
 * WithFigures puts in running text: it matches the element whose only child elements are those
 * figures (or that has none), never a figure on its own. Whitespace is normalised as Testing
 * Library's own matcher does.
 */
export const whole =
  (match: string | RegExp) =>
  (_: string, el: Element | null): boolean => {
    if (!el || el.tagName === "B" || ![...el.children].every((c) => c.tagName === "B"))
      return false;
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    return typeof match === "string" ? text === match : match.test(text);
  };
