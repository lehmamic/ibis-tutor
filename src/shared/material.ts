// material.ts – Small helpers about material, for the engine room and the pages.

// A file as the kid named it, without the time and number the engine room puts in front when saving it
// ("1733563200000-2-seite.jpg" → "seite.jpg"; older uploads have only the time).
export const uploadedName = (file: string): string => file.replace(/^\d+-(\d+-)?/, "") || file;
