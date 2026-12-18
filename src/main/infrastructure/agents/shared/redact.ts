const URL = /https?:\/\/\S+/g;
const EMAIL = /\S+@\S+\.\S+/g;

// Why: an agent may print a login address with one-time codes, and some messages name the account.
export const redact = (text: string): string => text.replace(URL, '<url>').replace(EMAIL, '<email>');
