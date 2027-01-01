// The public profile directory must never receive newly entered birthdates.
// An explicit profile edit atomically moves a legacy value into private storage.
export function validBirthday(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10) === value && value <= new Date().toISOString().slice(0,10);
}
export function buildPrivateBirthdayChanges(uid:string, publicProfile:object, birthday?:string): Record<string,unknown> {
  if (birthday === undefined) return {};
  if (birthday !== '' && !validBirthday(birthday)) throw new Error('Enter a valid birthday in the past.');
  const next = {...publicProfile} as Record<string,unknown>;
  delete next.birthday;
  return {['users/'+uid]:next,['vayroxPrivateProfiles/'+uid+'/birthday']: birthday || null};
}
