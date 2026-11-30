// breakpoints.ts – Window widths where the layout changes. CSS variables do not work inside
// @media, so these are constants that the styled blocks put into their media queries.
export const NARROW = 1100;  // below: the Ibis panel becomes a drawer
export const PLAN_ONE_COLUMN = 1250; // below: the plan has one column
export const WIDE = 1500;    // from here: «Heute» has two columns
