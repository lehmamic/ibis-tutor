// breakpoints.ts – Window widths where the layout changes. CSS variables do not work inside
// @media, so these are constants that the styled blocks put into their media queries.
export const NARROW = 1100;  // below: the Ibis panel becomes a drawer
export const WIDE = 1500;    // from here: «Heute» has two columns
export const STEP_ROW = 600;   // a step card at least this wide: buttons on the right of the text, not below (container query)
export const SETTING_ROW = 560; // a settings row narrower than this: the control goes below its name (container query)
