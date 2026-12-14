import { useState, useEffect, FormEvent, ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createTicket, UnreadableTicketsError } from '../api/ticketAPI';
import { TicketData } from '../interfaces/TicketData';
import { UserData } from '../interfaces/UserData';
import { retrieveUsers } from '../api/userAPI';
import SaveError from '../components/SaveError';

const CreateTicket = () => {
  const [newTicket, setNewTicket] = useState<TicketData | undefined>(
    {
      id: 0,
      name: '',
      description: '',
      status: 'Todo',
      assignedUserId: 1,
      assignedUser: null
    }
  );

  const [saveError, setSaveError] = useState<{ text?: string } | null>(null);

  const navigate = useNavigate();

  const [users, setUsers] = useState<UserData[] | undefined>([]);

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
    if (newTicket){
      try {
        const data = await createTicket(newTicket);
        console.log(data);
        navigate('/');
      } catch (err) {
        console.error('Failed to save ticket:', err);
        setSaveError({ text: err instanceof UnreadableTicketsError ? err.message : undefined });
      }
    }
  }

  const handleTextAreaChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setNewTicket((prev) => (prev ? { ...prev, [name]: value } : undefined));
  };

  const handleTextChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setNewTicket((prev) => (prev ? { ...prev, [name]: value } : undefined));
  }

  const handleUserChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setNewTicket((prev) => (prev ? { ...prev, [name]: value } : undefined));
  }

  return (
    <>
      <div className='container'>
        <form className='form' onSubmit=
        {handleSubmit}>
          <h1>Create Ticket</h1>
          <label htmlFor='tName'>Ticket Name</label>
          <textarea 
            id='tName'
            name='name'
            value={newTicket?.name || ''}
            onChange={handleTextAreaChange}
            />
          <label htmlFor='tStatus'>Ticket Status</label>
          <select 
            name='status' 
            id='tStatus'
            value={newTicket?.status || ''}
            onChange={handleTextChange}
          >
            <option value='Todo'>Todo</option>
            <option value='In Progress'>In Progress</option>
            <option value='Done'>Done</option>
          </select>
          <label htmlFor='tDescription'>Ticket Description</label>
          <textarea 
            id='tDescription'
            name='description'
            value={newTicket?.description || ''}
            onChange={handleTextAreaChange}
          />
          <label htmlFor='tUserId'>User's ID</label>
          <select
            id='tUserId'
            name='assignedUserId'
            value={newTicket?.assignedUserId || ''}
            onChange={handleUserChange}
          >
            {users ? users.map((user) => {
              return (
                <option key={user.id} value={String(user.id)}>
                  {user.username}
                </option>
              )
            }) : (
            <textarea 
              name='assignedUserId'
              value={newTicket?.assignedUserId || 0}
              onChange={handleTextAreaChange}
            />
            )
          }
          </select>
          {saveError && <SaveError>{saveError.text}</SaveError>}
          <button type='submit' onSubmit={handleSubmit}>Submit Form</button>
        </form>
      </div>
    </>
  )
};

export default CreateTicket;
