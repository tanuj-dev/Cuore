import { chosenClinic, clinicsFor, visitPlace } from '../clinics';

const main = { id: 'main', isMain: true, name: 'City Clinic', addressLine: '1 Main Road' };
const second = { id: 'abc', isMain: false, name: 'Evening Clinic', addressLine: '12 Hill Road' };

describe('clinics', () => {
  it('offers clinics for a walk-in only', () => {
    const doctor = { clinics: [main, second] };
    expect(clinicsFor(doctor, 'in_person')).toHaveLength(2);
    expect(clinicsFor(doctor, 'video')).toEqual([]);
    expect(clinicsFor({}, 'in_person')).toEqual([]);
    expect(clinicsFor(null, 'in_person')).toEqual([]);
  });

  it('never guesses between two clinics, and takes the only one', () => {
    expect(chosenClinic([main, second], null)).toBeNull();
    expect(chosenClinic([main, second], 'abc')).toBe(second);
    expect(chosenClinic([main, second], 'gone')).toBeNull();
    expect(chosenClinic([second], null)).toBe(second);
    expect(chosenClinic([], 'abc')).toBeNull();
  });

  it('names the place of a booked visit', () => {
    expect(visitPlace({ location: second })).toEqual({ name: 'Evening Clinic', address: '12 Hill Road' });
    expect(visitPlace({ location: { name: '', addressLine: '12 Hill Road' } })).toEqual({ name: '12 Hill Road', address: '' });
    expect(visitPlace({ location: null })).toBeNull();
    expect(visitPlace({})).toBeNull();
  });
});
