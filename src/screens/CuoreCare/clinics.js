/**
 * A doctor may see walk-in patients at more than one clinic, each with its own hours. The server
 * sends `doctor.clinics` only when there is something to say about it; a doctor with one clinic
 * has no list and books exactly as before.
 */

/** Clinics to choose from for this kind of consultation. Only a walk-in happens at a place. */
export function clinicsFor(doctor, mode) {
  if (mode !== 'in_person') return [];
  return (Array.isArray(doctor?.clinics) ? doctor.clinics : []).filter(c => c && c.id);
}

/** The clinic a booking goes to: the patient's pick, or the only one there is. */
export function chosenClinic(clinics, pickedId) {
  if (clinics.length === 1) return clinics[0];
  return clinics.find(c => c.id === pickedId) || null;
}

/** Where a booked walk-in happens: { name, address }, or null when the server named no clinic. */
export function visitPlace(appointment) {
  const l = appointment?.location;
  if (!l || !(l.name || l.addressLine)) return null;
  return { name: l.name || l.addressLine, address: l.name ? l.addressLine || '' : '' };
}
