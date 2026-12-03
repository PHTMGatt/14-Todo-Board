import { ChangeEvent } from 'react';
import { UserData } from '../interfaces/UserData';

type AssigneeSelectProps = {
  users: UserData[] | undefined;
  value: number | string | null | undefined;
  onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
};

// The assignee picker, shared by Create and Edit so both forms can set it.
const AssigneeSelect = ({ users, value, onChange }: AssigneeSelectProps) => (
  <>
    <label htmlFor='tUserId'>User's ID</label>
    <select
      id='tUserId'
      name='assignedUserId'
      value={value === null || value === undefined ? '' : String(value)}
      onChange={onChange}
    >
      {users?.map((user) => (
        <option key={user.id} value={String(user.id)}>
          {user.username}
        </option>
      ))}
    </select>
  </>
);

export default AssigneeSelect;
