import { DEPARTMENT, GENDERS, SECTIONS, YEARS } from '../config/events';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^(?:\+91)?\d{10}$/;

export { DEPARTMENT, GENDERS, SECTIONS, YEARS };

export const emptyMember = () => ({
  name: '',
  email: '',
  phone: '',
  department: DEPARTMENT,
  year: '',
  section: '',
  gender: '',
});

export function normalizePhone(value) {
  return String(value || '').trim().replace(/[\s\-()]+/g, '');
}

export function isValidEmail(value) {
  return EMAIL_RE.test(String(value || '').trim().toLowerCase());
}

export function isValidPhone(value) {
  return PHONE_RE.test(normalizePhone(value));
}

export function messageOf(err) {
  return err?.message || err?.error || 'Something went wrong. Please try again.';
}

export function validateLoginForm({ email, password }) {
  const errors = {};
  if (!String(email || '').trim()) {
    errors.email = 'Email is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (!String(password || '')) {
    errors.password = 'Password is required.';
  }
  return errors;
}

export function validateSignupForm({ email, password, confirm_password }) {
  const errors = {};
  if (!String(email || '').trim()) {
    errors.email = 'Email is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Please enter a valid email address.';
  }
  if (String(password || '').length < 8) {
    errors.password = 'Password must contain at least 8 characters.';
  }
  if (!String(confirm_password || '')) {
    errors.confirm_password = 'Please confirm your password.';
  } else if (password !== confirm_password) {
    errors.confirm_password = 'Passwords do not match.';
  }
  return errors;
}

export function validateParticipant(person, prefix) {
  const errors = {};
  if (!String(person?.name || '').trim()) {
    errors[`${prefix}.name`] = 'Name is required.';
  }
  if (!String(person?.email || '').trim()) {
    errors[`${prefix}.email`] = 'Email is required.';
  } else if (!isValidEmail(person.email)) {
    errors[`${prefix}.email`] = 'Please enter a valid email address.';
  }
  if (!String(person?.phone || '').trim()) {
    errors[`${prefix}.phone`] = 'Phone number is required.';
  } else if (!isValidPhone(person.phone)) {
    errors[`${prefix}.phone`] = 'Enter a valid 10-digit phone number (optional +91).';
  }
  if (!YEARS.includes(person?.year)) {
    errors[`${prefix}.year`] = 'Please select a year.';
  }
  if (!SECTIONS.includes(person?.section)) {
    errors[`${prefix}.section`] = 'Please select a section.';
  }
  if (!GENDERS.includes(person?.gender)) {
    errors[`${prefix}.gender`] = 'Please select a gender.';
  }
  return errors;
}

export function validateTeamForm({ teamName, lead, members }) {
  const errors = {};
  if (!String(teamName || '').trim()) {
    errors.team_name = 'Team name is required.';
  }
  Object.assign(errors, validateParticipant(lead, 'lead'));
  if (!Array.isArray(members) || members.length !== 2) {
    errors.members = 'Please provide details for exactly two team members.';
    return errors;
  }
  Object.assign(errors, validateParticipant(members[0], 'member0'));
  Object.assign(errors, validateParticipant(members[1], 'member1'));
  return errors;
}
