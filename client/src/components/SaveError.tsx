const SaveError = ({ children }: { children?: string }) => {
  return (
    <p className='form-error' role='alert'>
      {children ?? 'Couldn’t save your ticket. Your text is still here, so try again. This browser’s storage may be full or blocked.'}
    </p>
  );
};

export default SaveError;
