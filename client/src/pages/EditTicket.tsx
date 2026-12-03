import { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { retrieveTicket, updateTicket } from '../api/ticketAPI';
import { TicketData } from '../interfaces/TicketData';
import { UserData } from '../interfaces/UserData';
import { retrieveUsers } from '../api/userAPI';
import AssigneeSelect from '../components/AssigneeSelect';
import { ticketIdFromLocation } from '../utils/ticketRoute';

const EditTicket = () => {
  const [ticket, setTicket] = useState<TicketData | undefined>();
  const [error, setError] = useState('');
  const [users, setUsers] = useState<UserData[] | undefined>([]);

  const navigate = useNavigate();
  const { search, state } = useLocation();

  const ticketId = ticketIdFromLocation(search, state);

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

  useEffect(() => {
    let ignore = false;
    retrieveUsers()
      .then((data) => {
        if (!ignore) setUsers(data);
      })
      .catch((err) => console.error('Failed to retrieve user info', err));
    return () => {
      ignore = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (ticket && ticket.id !== null){
      try {
        setError('');
        await updateTicket(ticket.id, ticket);
        navigate('/');
      } catch (err) {
        console.error('Failed to update ticket:', err);
        setError(err instanceof Error ? err.message : 'The ticket could not be saved.');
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
                required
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
              <AssigneeSelect users={users} value={ticket.assignedUserId} onChange={handleChange} />
              {error && <p className='form-error' role='alert'>{error}</p>}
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
