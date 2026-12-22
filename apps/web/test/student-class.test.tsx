import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import StudentClassPage from '~/routes/student/class';
import { server } from './setup';
import { future, HOUR, past, renderAt, signInStudent } from './student-test-utils';

beforeEach(signInStudent);

describe('student class page', () => {
  it('lists open labs first, nearest deadline on top, each linking to its lab', async () => {
    server.use(
      http.get('*/v1/classes', () =>
        HttpResponse.json({ items: [{ id: 2, code: 'CSC-A', name: 'Data structures' }] }),
      ),
      http.get('*/v1/classes/:classId/labs', ({ params }) => {
        expect(params.classId).toBe('2');
        return HttpResponse.json({
          items: [
            { id: 5, title: 'Old lab', deadline: past() },
            { id: 6, title: 'Later lab', deadline: future(72 * HOUR) },
            { id: 7, title: 'Soon lab', deadline: future(2 * HOUR) },
          ],
        });
      }),
    );

    renderAt('/student/classes/2', '/student/classes/:classId', <StudentClassPage />);

    expect(await screen.findByRole('heading', { name: 'Data structures' })).toBeInTheDocument();
    const rows = (await screen.findAllByRole('row')).slice(1);
    expect(rows.map((r) => within(r).getByRole('link').textContent)).toEqual([
      'Soon lab',
      'Later lab',
      'Old lab',
    ]);
    expect(rows.map((r) => within(r).queryByText(/^(Open|Closed)$/)?.textContent)).toEqual([
      'Open',
      'Open',
      'Closed',
    ]);
    expect(rows.map((r) => within(r).getByRole('link').getAttribute('href'))).toEqual([
      '/student/labs/7',
      '/student/labs/6',
      '/student/labs/5',
    ]);
  });
});
