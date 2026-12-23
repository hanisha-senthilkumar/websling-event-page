export const DEPARTMENT = 'Computer Science and Engineering';
export const YEARS = ['Year I', 'Year II', 'Year III', 'Year IV'];
export const SECTIONS = ['A', 'B', 'C', 'D'];
export const GENDERS = ['Male', 'Female'];

export const COMMON_SCHEDULE = {
  date: '30.12.2026',
  timing: '9:30 a.m. - 4:00 p.m.',
  venue: 'F Block',
};

export const EVENTS_CONFIG = [
  {
    id: 'zero-shot',
    category: '01 • First Year',
    name: 'ZERO SHOT',
    description: 'Turn your ideas into powerful AI dashboards with the perfect prompt!',
    date: COMMON_SCHEDULE.date,
    timing: COMMON_SCHEDULE.timing,
    venue: COMMON_SCHEDULE.venue,
  },
  {
    id: 'spec-telepathy',
    category: '02 • Second Year',
    name: 'SPEC TELEPATHY',
    description: 'Turn the client query into a website with a team of developers.',
    date: COMMON_SCHEDULE.date,
    timing: COMMON_SCHEDULE.timing,
    venue: COMMON_SCHEDULE.venue,
  },
  {
    id: 'auto-ops',
    category: '03 • Third Year',
    name: 'AUTO OPS',
    description: 'Pick an algorithm and build your own ML solution.',
    date: COMMON_SCHEDULE.date,
    timing: COMMON_SCHEDULE.timing,
    venue: COMMON_SCHEDULE.venue,
  },
];

export const PRIZES_CONTENT = {
  heading: 'Exciting Gifts and Prizes!',
  items: [
    {
      id: 'all-participants',
      title: 'Gifts for All Participants',
      description: 'Every participant will receive a special gift as a token of appreciation.',
      icon: 'gift',
    },
    {
      id: 'top-winners',
      title: 'Top 3 Winners',
      description: 'The First, Second, and Third Prize winners will receive certificates along with special gifts.',
      icon: 'trophy',
    },
    {
      id: 'lucky-draw',
      title: 'Lucky Draw',
      description: 'One lucky participant will be randomly selected from all registered participants and will receive an exciting special prize!',
      icon: 'ticket',
    },
  ],
  closing: 'Participate, Have Fun, and Win Exciting Rewards!',
};

export function getEventMeta(eventId) {
  return EVENTS_CONFIG.find((event) => event.id === eventId) || null;
}
