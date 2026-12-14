import { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { retrieveTicket, TicketNotFoundError, UnreadableTicketsError, updateTicket } from '../api/ticketAPI';
import { TicketData } from '../interfaces/TicketData';
import SaveError from '../components/SaveError';

const EditTicket = () => {
  const [ticket, setTicket] = useState<TicketData | undefined>();
  const [saveError, setSaveError] = useState<{ text?: string } | null>(null);

  const navigate = useNavigate();
  const { state, search } = useLocation();

  const addressId = new URLSearchParams(search).get('id');
  const ticketId = addressId === null ? (state as Pick<TicketData, 'id'> | null)?.id ?? null : Number(addressId);

  useEffect(() => {
    let ignore = false;
    retrieveTicket(ticketId)
      .then((data) => {
        if (!ignore) setTicket(data);
      })
      .catch((err) => console.error('Failed to retrieve ticket:', err));
    return () => {
      ignore = true;
    };
  }, [ticketId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (ticket && ticket.id !== null){
      try {
        await updateTicket(ticket.id, ticket);
        navigate('/');
      } catch (err) {
        console.error('Failed to save ticket:', err);
        if (err instanceof TicketNotFoundError) setSaveError({ text: 'This ticket was deleted. Your text is still here.' });
        else setSaveError({ text: err instanceof UnreadableTicketsError ? err.message : undefined });
      }
    }
    else{
      console.error('Ticket data is undefined.');
    }
  }

  const handleTextAreaChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setTicket((prev) => (prev ? { ...prev, [name]: value } : undefined));
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setTicket((prev) => (prev ? { ...prev, [name]: value } : undefined));
  };

  return (
    <>
      <div className='container'>
        {
          ticket ? (
            <form className='form' onSubmit={handleSubmit}>
              <h1>Edit Ticket</h1>
              <label htmlFor='tName'>Ticket Name</label>
              <textarea
                id='tName'
                name='name'
                value={ticket.name || ''}
                onChange={handleTextAreaChange}
                />
              <label htmlFor='tStatus'>Ticket Status</label>
              <select
                name='status'
                id='tStatus'
                value={ticket.status || ''}
                onChange={handleChange}
              >
                <option  value='Todo'>Todo</option>
                <option  value='In Progress'>In Progress</option>
                <option  value='Done'>Done</option>
            </select>
            <label htmlFor='tDescription'>Ticket Description</label>
              <textarea
                id='tDescription'
                name='description'
                value={ticket.description || ''}
                onChange={handleTextAreaChange}
              />
              {saveError && <SaveError>{saveError.text}</SaveError>}
              <button type='submit'>Submit Form</button>
            </form>
          ) : (
            <div>Issues fetching ticket</div>
          )
        }
      </div>  
    </>
  );
};

export default EditTicket;
