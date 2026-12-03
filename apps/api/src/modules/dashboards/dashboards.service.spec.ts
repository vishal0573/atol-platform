import { taskEntity } from './dashboards.service';

describe('taskEntity', () => {
  const none = { enquiry: null, placement: null, emailThreadId: null };

  it('names the record a task belongs to so the dashboard can show a reference', () => {
    expect(taskEntity({ ...none, enquiry: { number: 'ENQ-1' } })).toBe('ENQUIRY');
    expect(taskEntity({ ...none, placement: { number: 'PL-1' } })).toBe('PLACEMENT');
    expect(taskEntity({ ...none, emailThreadId: 't1' })).toBe('EMAIL');
    expect(taskEntity(none)).toBeNull();
  });
});
