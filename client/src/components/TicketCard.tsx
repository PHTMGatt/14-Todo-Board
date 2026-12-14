import { Link } from 'react-router-dom';
import { MouseEventHandler, useState } from 'react';
import SaveError from './SaveError';

import { TicketData } from '../interfaces/TicketData';
import { ApiMessage } from '../interfaces/ApiMessage';

interface TicketCardProps {
  ticket: TicketData;
  deleteTicket: (ticketId: number) => Promise<ApiMessage>;
}

const TicketCard = ({ ticket, deleteTicket }: TicketCardProps) => {
  const [deleteFailed, setDeleteFailed] = useState(false);

  const handleDelete: MouseEventHandler<HTMLButtonElement> = async (event) => {
    const ticketId = Number(event.currentTarget.value);
    if (!Number.isNaN(ticketId)) {
      try {
        await deleteTicket(ticketId);
        setDeleteFailed(false);
      } catch (error) {
        console.error('Failed to delete ticket:', error);
        setDeleteFailed(true);
      }
    }
  };

  return (
    <article className='ticket-card'>
      <div className='ticket-card-copy'>
        <h3>{ticket.name}</h3>
        <p className='ticket-description'>{ticket.description}</p>
      </div>

      <div className='ticket-meta'>
        <span className='assignee-avatar' aria-hidden='true'>
          {ticket.assignedUser?.username?.slice(0, 2).toUpperCase() || '—'}
        </span>
        <span>{ticket.assignedUser?.username || 'Unassigned'}</span>
      </div>

      <div className='ticket-actions'>
        <Link to={`/edit?id=${ticket.id}`} state={{ id: ticket.id }} className='editBtn'>
          Edit
        </Link>
        <button
          type='button'
          value={String(ticket.id)}
          onClick={handleDelete}
          className='deleteBtn'
        >
          Delete
        </button>
      </div>
      {deleteFailed && <SaveError>Couldn’t delete your ticket. Please try again.</SaveError>}
    </article>
  );
};

export default TicketCard;
