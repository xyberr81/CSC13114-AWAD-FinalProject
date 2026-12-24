import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fetchClient } from '~/api/client';
import { server } from './setup';

describe('fetchClient', () => {
  it('turns a failure without a body into a problem', async () => {
    server.use(http.get('*/v1/classes', () => new HttpResponse(null, { status: 502 })));
    const { data, error } = await fetchClient.GET('/v1/classes');
    expect(data).toBeUndefined();
    expect(error).toMatchObject({
      type: 'about:blank',
      status: 502,
      detail: 'The server did not answer. Try again in a moment.',
    });
  });

  it('turns a plain-text failure into a problem with its status', async () => {
    server.use(http.get('*/v1/classes', () => new HttpResponse('Not Found', { status: 404 })));
    const { error } = await fetchClient.GET('/v1/classes');
    expect(error).toMatchObject({
      status: 404,
      detail: 'The server answered 404 without saying why.',
    });
  });

  it('keeps the problem the API sends', async () => {
    const problem = {
      type: 'https://leetkob.example/problems/forbidden',
      title: 'Forbidden',
      status: 403,
      detail: 'Only an admin can do this.',
    };
    server.use(
      http.get('*/v1/classes', () =>
        HttpResponse.json(problem, {
          status: 403,
          headers: { 'content-type': 'application/problem+json' },
        }),
      ),
    );
    const { error } = await fetchClient.GET('/v1/classes');
    expect(error).toEqual(problem);
  });
});
