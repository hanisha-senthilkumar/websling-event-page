import React, { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/api';
import Footer from '../components/Footer';
import Header from '../components/Header';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../context/AuthContext';
import { getEventMeta } from '../config/events';
import {
  DEPARTMENT,
  GENDERS,
  SECTIONS,
  YEARS,
  emptyMember,
  messageOf,
  validateTeamForm,
} from '../utils/validation';

function PersonFields({
  title,
  prefix,
  value,
  onChange,
  errors,
  emailLocked = false,
}) {
  const baseId = useId();
  const fieldErr = (name) => errors[`${prefix}.${name}`] || '';

  return (
    <section className="person-block">
      <h3>{title}</h3>
      <div className="form-grid">
        <div className={`field ${fieldErr('name') ? 'has-error' : ''}`}>
          <label htmlFor={`${baseId}-name`} className="field-label">
            <span>Name</span>
            <span className="req-star" aria-hidden="true">*</span>
          </label>
          <input
            id={`${baseId}-name`}
            value={value.name || ''}
            onChange={(e) => onChange('name', e.target.value)}
            autoComplete="off"
            required
            aria-invalid={fieldErr('name') ? 'true' : 'false'}
          />
          {fieldErr('name') && <span className="field-error" role="alert">{fieldErr('name')}</span>}
        </div>

        <div className={`field ${fieldErr('email') ? 'has-error' : ''}`}>
          <label htmlFor={`${baseId}-email`} className="field-label">
            <span>Email</span>
            <span className="req-star" aria-hidden="true">*</span>
          </label>
          <input
            id={`${baseId}-email`}
            type="email"
            value={value.email || ''}
            onChange={(e) => onChange('email', e.target.value)}
            readOnly={emailLocked}
            autoComplete="off"
            required
            aria-invalid={fieldErr('email') ? 'true' : 'false'}
          />
          {fieldErr('email') && <span className="field-error" role="alert">{fieldErr('email')}</span>}
        </div>

        <div className={`field ${fieldErr('phone') ? 'has-error' : ''}`}>
          <label htmlFor={`${baseId}-phone`} className="field-label">
            <span>Phone Number</span>
            <span className="req-star" aria-hidden="true">*</span>
          </label>
          <input
            id={`${baseId}-phone`}
            type="tel"
            placeholder="+91 9876543210"
            value={value.phone || ''}
            onChange={(e) => onChange('phone', e.target.value)}
            autoComplete="off"
            required
            aria-invalid={fieldErr('phone') ? 'true' : 'false'}
          />
          {fieldErr('phone') && <span className="field-error" role="alert">{fieldErr('phone')}</span>}
        </div>

        <div className="field">
          <label htmlFor={`${baseId}-dept`} className="field-label">
            <span>Department</span>
          </label>
          <input id={`${baseId}-dept`} value={DEPARTMENT} readOnly />
        </div>

        <div className={`field ${fieldErr('year') ? 'has-error' : ''}`}>
          <label htmlFor={`${baseId}-year`} className="field-label">
            <span>Year</span>
            <span className="req-star" aria-hidden="true">*</span>
          </label>
          <select
            id={`${baseId}-year`}
            value={value.year || ''}
            onChange={(e) => onChange('year', e.target.value)}
            required
            aria-invalid={fieldErr('year') ? 'true' : 'false'}
          >
            <option value="">Select year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          {fieldErr('year') && <span className="field-error" role="alert">{fieldErr('year')}</span>}
        </div>

        <div className={`field ${fieldErr('section') ? 'has-error' : ''}`}>
          <label htmlFor={`${baseId}-section`} className="field-label">
            <span>Section</span>
            <span className="req-star" aria-hidden="true">*</span>
          </label>
          <select
            id={`${baseId}-section`}
            value={value.section || ''}
            onChange={(e) => onChange('section', e.target.value)}
            required
            aria-invalid={fieldErr('section') ? 'true' : 'false'}
          >
            <option value="">Select section</option>
            {SECTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          {fieldErr('section') && <span className="field-error" role="alert">{fieldErr('section')}</span>}
        </div>

        <div className={`field ${fieldErr('gender') ? 'has-error' : ''}`}>
          <label htmlFor={`${baseId}-gender`} className="field-label">
            <span>Gender</span>
            <span className="req-star" aria-hidden="true">*</span>
          </label>
          <select
            id={`${baseId}-gender`}
            value={value.gender || ''}
            onChange={(e) => onChange('gender', e.target.value)}
            required
            aria-invalid={fieldErr('gender') ? 'true' : 'false'}
          >
            <option value="">Select gender</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          {fieldErr('gender') && <span className="field-error" role="alert">{fieldErr('gender')}</span>}
        </div>
      </div>
    </section>
  );
}

function CoordinatorsSuccessPanel({ eventMeta, registration, coordinators, whatsappUrl, whatsappIsPlaceholder }) {
  return (
    <section className="reg-success-panel" aria-label="Registration confirmation and coordinators">
      <div className="reg-success-badge">REGISTERED TEAM: {registration.team_name}</div>
      <h2>You&apos;re in for {eventMeta.name}!</h2>
      <p className="muted">
        {eventMeta.date} • {eventMeta.timing} • {eventMeta.venue}
      </p>

      {Array.isArray(coordinators) && coordinators.length > 0 && (
        <div className="coord-list">
          <h3>Event Coordinators</h3>
          <div className="coord-cards">
            {coordinators.map((coord, idx) => (
              <div key={idx} className="coord-item">
                <strong>{coord.name}</strong>
                {coord.tel ? (
                  <a className="tel-link" href={`tel:${coord.tel}`}>
                    Call {coord.phone}
                  </a>
                ) : (
                  <span className="muted">{coord.phone}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="reg-whatsapp-row">
        {whatsappUrl ? (
          <a
            className="button primary"
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
          >
            Join WhatsApp Group →
          </a>
        ) : whatsappIsPlaceholder ? (
          <p className="notice info">
            WhatsApp group invite link for {eventMeta.name} is marked as a placeholder and will be shared once confirmed.
          </p>
        ) : null}
      </div>
    </section>
  );
}

export default function TeamRegistrationPage({ user: userProp, onLogout: onLogoutProp }) {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const {
    user: ctxUser,
    events,
    eventsLoaded,
    upsertCachedRegistration,
    logout: ctxLogout,
  } = useAuth();
  const user = userProp ?? ctxUser;
  const onLogout = onLogoutProp ?? ctxLogout;
  const eventMeta = getEventMeta(eventId);
  const cachedEvent = events.find((ev) => ev.id === eventId);
  const knownUnregistered = Boolean(eventsLoaded && cachedEvent && !cachedEvent.registered);

  const [teamName, setTeamName] = useState('');
  const [lead, setLead] = useState(() => ({
    name: '',
    email: user?.email || '',
    phone: '',
    department: DEPARTMENT,
    year: '',
    section: '',
    gender: '',
  }));
  const [members, setMembers] = useState([emptyMember(), emptyMember()]);
  const [existing, setExisting] = useState(null);
  const [coordinators, setCoordinators] = useState([]);
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [whatsappIsPlaceholder, setWhatsappIsPlaceholder] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(() => !knownUnregistered);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!eventMeta) {
      toast.error('Event not found.');
      navigate('/events', { replace: true });
      return;
    }

    if (eventMeta.comingSoon) {
      toast.info(`${eventMeta.name} details will be announced soon.`);
      navigate('/events', { replace: true });
      return;
    }

    if (knownUnregistered) {
      if (eventMeta.registrationClosed) {
        toast.info(`Registration for ${eventMeta.name} is closed.`);
        navigate('/events', { replace: true });
        return undefined;
      }
      setExisting(null);
      setLead((prev) => ({ ...prev, email: user?.email || prev.email }));
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    api
      .get(`/events/${eventId}/team`)
      .then((res) => {
        if (!active) return;
        const reg = res.registration;
        setExisting(reg);
        setTeamName(reg.team_name || '');
        setLead({
          name: reg.team_lead_name || '',
          email: user?.email || reg.team_lead_email || '',
          phone: reg.team_lead_phone || '',
          department: DEPARTMENT,
          year: reg.team_lead_year || '',
          section: reg.team_lead_section || '',
          gender: reg.team_lead_gender || '',
        });
        setMembers(
          [1, 2].map((num) => ({
            name: reg[`member${num}_name`] || '',
            email: reg[`member${num}_email`] || '',
            phone: reg[`member${num}_phone`] || '',
            department: DEPARTMENT,
            year: reg[`member${num}_year`] || '',
            section: reg[`member${num}_section`] || '',
            gender: reg[`member${num}_gender`] || '',
          }))
        );
        setCoordinators(res.coordinators || []);
        setWhatsappUrl(res.whatsapp_url || '');
        setWhatsappIsPlaceholder(Boolean(res.whatsapp_is_placeholder));
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 404) {
          if (eventMeta.registrationClosed) {
            toast.info(`Registration for ${eventMeta.name} is closed.`);
            navigate('/events', { replace: true });
            return;
          }
          setExisting(null);
          setLead((prev) => ({ ...prev, email: user?.email || prev.email }));
        } else {
          toast.error(messageOf(err));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId, eventMeta, knownUnregistered, navigate, toast, user?.email]);

  if (!eventMeta) return null;

  function updateLead(field, val) {
    setLead((prev) => ({ ...prev, [field]: val }));
    setErrors((prev) => ({ ...prev, [`lead.${field}`]: '' }));
  }

  function updateMember(index, field, val) {
    setMembers((prev) => prev.map((m, i) => (i === index ? { ...m, [field]: val } : m)));
    setErrors((prev) => ({ ...prev, [`member${index}.${field}`]: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;

    const formErrors = validateTeamForm({
      teamName,
      lead: { ...lead, email: user?.email || lead.email },
      members,
    });
    setErrors(formErrors);

    if (Object.keys(formErrors).length > 0) {
      const hasMemberError = Object.keys(formErrors).some((k) => k.startsWith('member'));
      toast.error(
        hasMemberError
          ? 'Please provide details for exactly two team members.'
          : 'Please fix the highlighted fields.'
      );
      return;
    }

    setBusy(true);
    try {
      const payload = {
        team_name: teamName.trim(),
        team_lead: {
          ...lead,
          email: user?.email || lead.email,
          department: DEPARTMENT,
        },
        members: members.map((m) => ({ ...m, department: DEPARTMENT })),
      };

      const res = existing
        ? await api.put(`/events/${eventId}/register/${existing.registration_id}`, payload)
        : await api.post(`/events/${eventId}/register`, payload);

      setExisting(res.registration);
      setCoordinators(res.coordinators || []);
      setWhatsappUrl(res.whatsapp_url || '');
      setWhatsappIsPlaceholder(Boolean(res.whatsapp_is_placeholder));
      upsertCachedRegistration(eventId, res.registration, res);
      toast.success(
        res.message || (existing ? 'Team details updated successfully!' : 'Team registered successfully!')
      );
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dashboard-shell">
      <Header
        user={user}
        onLogout={async () => {
          try {
            await onLogout();
            toast.success('Logged out successfully.');
            navigate('/', { replace: true });
          } catch (err) {
            toast.error(messageOf(err));
          }
        }}
      />

      <main className="team-page">
        <Link className="back-link" to="/events">
          ← Back to events
        </Link>

        <div className="team-heading">
          <span className="eyebrow">{eventMeta.category} • {eventMeta.name}</span>
          <h1>{existing ? 'View / Edit Team' : 'Register your team'}</h1>
          <p className="muted">
            {eventMeta.date} • {eventMeta.timing} • {eventMeta.venue}. Exactly three participants are
            required: Team Lead and two Team Members.
          </p>
        </div>

        {loading ? (
          <div className="dash-loading" role="status">
            <span className="spinner" aria-hidden="true" />
            <span>Loading registration details…</span>
          </div>
        ) : (
          <>
            {existing && (
              <CoordinatorsSuccessPanel
                eventMeta={eventMeta}
                registration={existing}
                coordinators={coordinators}
                whatsappUrl={whatsappUrl}
                whatsappIsPlaceholder={whatsappIsPlaceholder}
              />
            )}

            <form onSubmit={handleSubmit} className="team-form" noValidate>
              <div className={`field ${errors.team_name ? 'has-error' : ''}`}>
                <label htmlFor="team-name-input" className="field-label">
                  <span>Team Name</span>
                  <span className="req-star" aria-hidden="true">*</span>
                </label>
                <input
                  id="team-name-input"
                  value={teamName}
                  onChange={(e) => {
                    setTeamName(e.target.value);
                    setErrors((prev) => ({ ...prev, team_name: '' }));
                  }}
                  placeholder="Enter your squad name"
                  autoComplete="off"
                  required
                  aria-invalid={errors.team_name ? 'true' : 'false'}
                />
                {errors.team_name && (
                  <span className="field-error" role="alert">{errors.team_name}</span>
                )}
              </div>

              <PersonFields
                title="Team Lead (You)"
                prefix="lead"
                value={lead}
                onChange={updateLead}
                errors={errors}
                emailLocked
              />

              <PersonFields
                title="Team Member 1"
                prefix="member0"
                value={members[0]}
                onChange={(k, v) => updateMember(0, k, v)}
                errors={errors}
              />

              <PersonFields
                title="Team Member 2"
                prefix="member1"
                value={members[1]}
                onChange={(k, v) => updateMember(1, k, v)}
                errors={errors}
              />

              <button type="submit" className="button primary full team-submit" disabled={busy}>
                {busy ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    <span>{existing ? 'Saving changes…' : 'Registering team…'}</span>
                  </>
                ) : (
                  <span>{existing ? 'Save Changes →' : 'Register Team →'}</span>
                )}
              </button>
            </form>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
