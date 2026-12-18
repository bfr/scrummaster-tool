// Not a button: what is asked when you pick a ticket in "Look up a ticket" (the sidebar's ticket search).
// `key` is the ticket's key, e.g. ABC-123.
export const ticketPrompt = (key) => `
  Retrieve ticket ${key} and summarize it: status, assignee, epic, story points and what is left to do.`;
