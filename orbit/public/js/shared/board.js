// The names of what people set up inside Orbit, for the browser and the functions.

/** Colours of tags and of notes on the calendar. The shades are in orbit.css. */
export const COLORS = { violet: 'Μοβ', blue: 'Μπλε', teal: 'Πετρόλ', green: 'Πράσινο', amber: 'Κίτρινο', orange: 'Πορτοκαλί', red: 'Κόκκινο', pink: 'Ροζ', gray: 'Γκρι' };

/** What each member of the team may do. Nobody but the owner touches connections, keys and the team. */
export const ROLES = {
  owner: { name: 'Ιδιοκτήτης', rank: 3 },
  full: { name: 'Πλήρης', rank: 2, about: 'Γράφει, δημοσιεύει, απαντά και εγκρίνει.' },
  needs: { name: 'Με έγκριση', rank: 1, about: 'Γράφει αναρτήσεις που βγαίνουν αφού τις εγκρίνει κάποιος. Οργανώνει τα μηνύματα, αλλά δεν απαντά δημόσια.' },
  read: { name: 'Μόνο βλέπει', rank: 0, about: 'Βλέπει τα πάντα και δεν αλλάζει τίποτα.' },
};
export const can = (me, role) => (ROLES[me?.role]?.rank ?? -1) >= ROLES[role].rank;
