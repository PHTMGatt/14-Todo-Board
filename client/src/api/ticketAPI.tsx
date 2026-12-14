import { TicketData } from '../interfaces/TicketData';
import { ApiMessage } from '../interfaces/ApiMessage';
import { demoUsers } from './userAPI';

const STORAGE_KEY = 'kanban-demo-tickets-v1';

const defaultTickets: TicketData[] = [
  {
    id: 1,
    name: 'Implement authentication',
    description: 'Set up user authentication using JWT tokens.',
    status: 'Todo',
    assignedUserId: 1,
    assignedUser: demoUsers[0],
  },
  {
    id: 2,
    name: 'Test the API',
    description: 'Test the API using Insomnia.',
    status: 'Todo',
    assignedUserId: 1,
    assignedUser: demoUsers[0],
  },
  {
    id: 3,
    name: 'Design landing page',
    description: 'Create wireframes and mockups for the landing page.',
    status: 'In Progress',
    assignedUserId: 1,
    assignedUser: demoUsers[0],
  },
  {
    id: 4,
    name: 'Deploy to production',
    description: 'Deploy the application to Render.',
    status: 'Todo',
    assignedUserId: 2,
    assignedUser: demoUsers[1],
  },
  {
    id: 5,
    name: 'Set up project repository',
    description: 'Create a new repository on GitHub and initialize it with a README file.',
    status: 'Done',
    assignedUserId: 2,
    assignedUser: demoUsers[1],
  },
];

const cloneTickets = (tickets: TicketData[]): TicketData[] =>
  tickets.map((ticket) => ({
    ...ticket,
    assignedUser: ticket.assignedUser ? { ...ticket.assignedUser } : null,
  }));

const hydrateTicket = (ticket: TicketData): TicketData => {
  const assignedUserId = ticket.assignedUserId === null ? null : Number(ticket.assignedUserId);
  const assignedUser = demoUsers.find((user) => user.id === assignedUserId) || null;

  return {
    ...ticket,
    assignedUserId,
    assignedUser: assignedUser ? { ...assignedUser } : null,
  };
};

// Something is saved in this browser, but it isn't a list of tickets. It stays as it is, so it can still be rescued.
export class UnreadableTicketsError extends Error {
  constructor(cause: unknown) {
    super('Your saved tickets can’t be read. They are still in this browser and nothing was changed. To start over with the sample tickets, clear this site’s data in your browser settings.');
    this.cause = cause;
  }

  cause: unknown;
}

// Every field this app saves, so a record it would change or drop on the next save counts as unreadable.
const isTicket = (value: unknown): value is TicketData => {
  if (value === null || typeof value !== 'object') return false;
  const { id, name, description, status, assignedUserId } = value as Record<string, unknown>;
  return typeof id === 'number'
    && [name, description, status].every((text) => text == null || typeof text === 'string')
    && (assignedUserId == null || typeof assignedUserId === 'number');
};

const parseTickets = (stored: string): TicketData[] => {
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed) || !parsed.every(isTicket)) {
      throw new Error('Invalid ticket data');
    }
    return parsed.map(hydrateTicket);
  } catch (error) {
    throw new UnreadableTicketsError(error);
  }
};

// Throws when the saved tickets can't be read. Every change starts here, so it can't save samples over them.
const readTickets = (): TicketData[] => {
  if (typeof window === 'undefined') {
    return cloneTickets(defaultTickets);
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);
  // Only null means nothing was ever saved here.
  if (stored !== null) return parseTickets(stored);

  const seeded = cloneTickets(defaultTickets);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  } catch (error) {
    console.warn('The sample tickets could not be saved in this browser.', error);
  }
  return seeded;
};

// For looking only: a browser that blocks storage still shows the sample board.
const viewTickets = (): TicketData[] => {
  try {
    return readTickets();
  } catch (error) {
    if (error instanceof UnreadableTicketsError) throw error;
    console.warn('Showing the sample tickets because this browser blocks storage.', error);
    return cloneTickets(defaultTickets);
  }
};

// Throws when the browser refuses the write (storage full or blocked), so the caller can tell the user.
const writeTickets = (tickets: TicketData[]) => {
  if (typeof window === 'undefined') return;

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
};

const retrieveTickets = async (): Promise<TicketData[]> => {
  return viewTickets();
};

const retrieveTicket = async (id: number | null): Promise<TicketData> => {
  const ticket = viewTickets().find((item) => item.id === id);
  if (!ticket) {
    throw new Error('Ticket not found');
  }
  return ticket;
};

// Never a deleted ticket's number again: an edit form still open on that one would overwrite the new ticket.
// Random, so it doesn't depend on the clock, and 2^52 or more, so it can't match a sample ticket or an older, clock-based number.
const newTicketId = (): number => {
  const [high, low] = crypto.getRandomValues(new Uint32Array(2));
  return 2 ** 52 + (high % 2 ** 20) * 2 ** 32 + low;
};

const createTicket = async (body: TicketData): Promise<TicketData> => {
  const tickets = readTickets();
  const ticket = hydrateTicket({ ...body, id: newTicketId() });

  writeTickets([...tickets, ticket]);
  return ticket;
};

export class TicketNotFoundError extends Error {}

const updateTicket = async (ticketId: number, body: TicketData): Promise<TicketData> => {
  const tickets = readTickets();
  const updated = hydrateTicket({ ...body, id: ticketId });
  const index = tickets.findIndex((ticket) => ticket.id === ticketId);

  if (index === -1) {
    throw new TicketNotFoundError('Ticket not found');
  }

  const nextTickets = [...tickets];
  nextTickets[index] = updated;
  writeTickets(nextTickets);
  return updated;
};

const deleteTicket = async (ticketId: number): Promise<ApiMessage> => {
  const tickets = readTickets();
  const nextTickets = tickets.filter((ticket) => ticket.id !== ticketId);

  // Already gone, for example deleted in another tab: that is what the visitor asked for.
  if (nextTickets.length !== tickets.length) writeTickets(nextTickets);
  return { message: 'Ticket deleted successfully' };
};

export { createTicket, deleteTicket, retrieveTickets, retrieveTicket, updateTicket };
