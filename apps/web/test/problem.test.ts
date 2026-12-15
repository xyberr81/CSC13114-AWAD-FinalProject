import { describe, expect, it } from 'vitest';
import { ApiProblemError, toApiProblemError } from '~/api/problem';

describe('ApiProblemError', () => {
  it('extracts the slug from a LeeTKOB problem URI', () => {
    const err = new ApiProblemError({
      type: 'https://leetkob.example/problems/invalid-credentials',
      title: 'Invalid credentials',
      status: 401,
      detail: 'The email or the password is wrong.',
    });

    expect(err.slug).toBe('invalid-credentials');
    expect(err.message).toBe('The email or the password is wrong.');
  });

  it('maps JSON pointers and query parameters to field names', () => {
    const err = toApiProblemError({
      type: 'https://leetkob.example/problems/validation',
      title: 'Invalid request',
      status: 400,
      detail: '2 fields are invalid',
      errors: [
        { pointer: '/email', detail: 'must not be blank' },
        { parameter: 'cursor', detail: 'must be a positive integer' },
      ],
    });

    expect(err.fieldErrors()).toEqual({
      email: 'must not be blank',
      cursor: 'must be a positive integer',
    });
  });
});
