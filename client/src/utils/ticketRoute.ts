// The edit page keeps the ticket id in the URL (/edit?id=3) so the link still
// works when opened in a new tab, bookmarked or reloaded. Router state is only
// a fallback for links created before the id moved into the URL.

export const editTicketPath = (id: number | null) => `/edit?id=${id ?? ''}`;

const toTicketId = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

export const ticketIdFromLocation = (search: string, state: unknown): number | null => {
  const fromUrl = toTicketId(new URLSearchParams(search).get('id'));
  if (fromUrl !== null) return fromUrl;

  const fromState = state && typeof state === 'object' && 'id' in state ? state.id : null;
  return toTicketId(fromState);
};
