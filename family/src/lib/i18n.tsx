"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, supabaseConfigured } from "./supabase";

export const LANGS = [
  { code: "de", label: "Deutsch", locale: "de-DE" },
  { code: "en", label: "English", locale: "en-GB" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];

const en = {
  // general
  loading: "Loading…",
  close: "Close",
  save: "Save",
  cancel: "Cancel",
  add: "Add",
  signOut: "Sign out",
  you: "(you)",
  anyone: "Anyone",
  me: "Me",
  parent: "Parent",
  teen: "Teen",
  wholeFamily: "Whole family",
  familyTag: "Family",
  // tabs
  tabToday: "Today",
  tabCalendar: "Calendar",
  tabLists: "Lists",
  tabChores: "Chores",
  tabFamily: "Family",
  // setup
  almostThere: "Almost there",
  notConnected: "Nestly isn't connected to its database yet. Set the Supabase URL and key in Vercel, then redeploy.",
  tagline: "Our family, organised.",
  email: "Email",
  emailPlaceholder: "you@example.com",
  sendLink: "Email me a sign-in link",
  sending: "Sending…",
  or: "or",
  continueGoogle: "Continue with Google",
  checkEmail: "Check your email",
  linkSent: "We sent a sign-in link to {email}. Open it on this phone.",
  otherEmail: "Use a different email",
  sendCode: "Email me a sign-in code",
  codeSent: "We sent a 6-digit code to {email}. Type it in here.",
  code: "Code",
  signIn: "Sign in",
  createAccount: "Create account",
  setPassword: "Password",
  setPasswordHelp: "Set or change the password you sign in with.",
  passwordSaved: "Password saved.",
  password: "Password",
  passwordHint: "At least 6 characters. Your phone can save it for you.",
  wrongPassword: "Email or password is wrong.",
  forgotPassword: "Forgot your password?",
  resetSent: "Link sent to {email}. Open it on this iPhone and choose your password.",
  newPasswordTitle: "Choose your password",
  newPasswordDone: "Password saved. You can now sign in with it in the home-screen app too.",
  savePassword: "Save password",
  skip: "Skip",
  continue: "Continue",
  emailFirst: "Enter your email first.",
  alreadyRegistered: "This email already has an account. Choose \"Sign in\".",
  confirmEmailOn: "Account created, but Supabase still requires email confirmation. Turn off \"Confirm email\" in Supabase, then sign in.",
  codeWrong: "That code didn't work. Check it, or request a new one.",
  welcome: "Welcome to Nestly",
  signedInAs: "Signed in as {email}",
  startFamily: "Start a family",
  haveCode: "I have a code",
  familyName: "Family name",
  familyNamePh: "The Smiths",
  inviteCode: "Invite code",
  yourName: "Your name",
  yourNamePh: "Mum, Dad, Alex…",
  yourColour: "Your colour",
  oneMoment: "One moment…",
  createFamily: "Create our family",
  joinFamily: "Join family",
  language: "Language",
  reminders: "Reminders",
  remindersHelp: "A notification on this phone 30 minutes before events, at 7:00 for all-day events, and at 17:00 for chores that are still open.",
  remindersOn: "Turn on reminders",
  remindersOff: "Turn off reminders",
  remindersAreOn: "Reminders are on for this phone.",
  remindersOnTest: "Reminders are on 🎉",
  remindersHomeScreen: "Open Nestly from its icon on your home screen to turn on reminders. On iPhone they don't work in Safari.",
  remindersDenied: "Notifications are blocked. Allow them in iPhone Settings > Notifications > Nestly.",
  remindersNotReady: "Reminders are being set up. Please try again in 5 minutes.",
  // today
  goodMorning: "Good morning",
  goodAfternoon: "Good afternoon",
  goodEvening: "Good evening",
  nothingElseToday: "Nothing else planned today.",
  tomorrow: "Tomorrow",
  myTodos: "My to-dos",
  from: "from {name}",
  choresToDo: "Chores to do",
  allChoresDone: "All chores done 🎉",
  forYou: "{n} for you",
  shopping: "Shopping",
  shoppingEmpty: "The shopping list is empty.",
  // lists
  lists: "Lists",
  newList: "+ New list",
  newListPh: "List name, e.g. Holiday packing",
  addShoppingPh: "Add milk, bread…",
  addPh: "Add something…",
  addTo: "Add to {list}",
  forLabel: "For:",
  onlyMine: "Only mine",
  nothingHere: "Nothing here yet. Add the first item above.",
  allDone: "All done 🎉",
  done: "Done",
  clearDone: "Clear done",
  deleteList: "Delete this list",
  renameList: "Rename list",
  edit: "Edit",
  confirmDeleteList: "Delete the list \"{name}\" and everything on it?",
  forName: "for {name}",
  addedBy: "added by {name}",
  forWhom: "For whom?",
  assign: "Assign to someone",
  remove: "Remove {text}",
  listShopping: "Shopping",
  listTodo: "To do",
  // chores
  chores: "Chores",
  addChore: "+ Chore",
  noChoresParent: "No chores yet. Add the first one, like “Empty the dishwasher”.",
  noChores: "No chores yet.",
  everyDay: "Every day",
  everyWeek: "Every week",
  once: "Once",
  yourTurn: "Your turn",
  theirTurn: "{name}'s turn",
  allChoresNow: "All chores done for now 🎉",
  doneBy: "by {name}",
  someone: "someone",
  parentsManage: "Parents add and change chores. You can tick them off.",
  markDone: "Mark {title} done",
  undo: "Undo {title}",
  editChore: "Edit chore",
  newChore: "New chore",
  whatToDo: "What needs doing?",
  whatToDoPh: "Empty the dishwasher",
  howOften: "How often?",
  whoTurns: "Who takes turns?",
  whoTurnsHint: "(in the order you tap; none = anyone)",
  saveChore: "Add chore",
  deleteChore: "Delete chore",
  confirmDelete: "Delete \"{name}\"?",
  // calendar
  calendar: "Calendar",
  addEvent: "+ Event",
  everyone: "Everyone",
  prevWeek: "Previous week",
  nextWeek: "Next week",
  today: "Today",
  nothingPlanned: "Nothing planned. Tap to add something.",
  comingUp: "Coming up",
  editEvent: "Edit event",
  newEvent: "New event",
  whatsHappening: "What's happening?",
  who: "Who",
  date: "Date",
  allDay: "All day",
  fromTime: "From",
  toTime: "To",
  repeat: "Repeat",
  never: "Never",
  where: "Where? (optional)",
  notes: "Notes (optional)",
  saveEvent: "Add event",
  deleteEvent: "Delete event",
  confirmDeleteRepeats: "Delete \"{name}\" and all its repeats?",
  onlyThis: "Only this one",
  allInSeries: "All in the series",
  deleteThisOne: "Delete only this one",
  confirmDeleteOne: "Delete \"{name}\" on this day only?",
  // family
  members: "Members",
  inviteSomeone: "Invite someone",
  inviteHelp: "Create a code, then they sign in to Nestly and choose “I have a code”. Codes work once and last 7 days.",
  inviteParent: "Invite a parent",
  inviteTeen: "Invite a teen",
  parentCode: "Parent invite code",
  teenCode: "Teen invite code",
  languageHelp: "Only changes the app for you.",
};

export type Key = keyof typeof en;
type Dict = Record<Key, string>;

const de: Dict = {
  loading: "Lädt…", close: "Schließen", save: "Speichern", cancel: "Abbrechen", add: "Hinzufügen",
  signOut: "Abmelden", you: "(du)", anyone: "Alle", me: "Ich", parent: "Elternteil", teen: "Teen",
  wholeFamily: "Ganze Familie", familyTag: "Familie",
  tabToday: "Heute", tabCalendar: "Kalender", tabLists: "Listen", tabChores: "Aufgaben", tabFamily: "Familie",
  almostThere: "Fast geschafft",
  notConnected: "Nestly ist noch nicht mit der Datenbank verbunden. Trage die Supabase-URL und den Schlüssel in Vercel ein und veröffentliche neu.",
  tagline: "Unsere Familie, gut organisiert.",
  email: "E-Mail", emailPlaceholder: "du@beispiel.de", sendLink: "Anmeldelink per E-Mail senden", sending: "Wird gesendet…",
  or: "oder", continueGoogle: "Weiter mit Google", checkEmail: "Schau in dein Postfach",
  linkSent: "Wir haben einen Anmeldelink an {email} geschickt. Öffne ihn auf diesem Handy.",
  otherEmail: "Andere E-Mail verwenden", sendCode: "Anmeldecode per E-Mail senden", codeSent: "Wir haben einen 6-stelligen Code an {email} geschickt. Gib ihn hier ein.", code: "Code", signIn: "Anmelden", createAccount: "Konto erstellen", setPassword: "Passwort", setPasswordHelp: "Lege das Passwort fest, mit dem du dich anmeldest, oder ändere es.", passwordSaved: "Passwort gespeichert.", password: "Passwort", passwordHint: "Mindestens 6 Zeichen. Dein iPhone kann es für dich speichern.", wrongPassword: "E-Mail oder Passwort ist falsch.", forgotPassword: "Passwort vergessen?", resetSent: "Link an {email} geschickt. Öffne ihn auf diesem iPhone und wähle dein Passwort.", newPasswordTitle: "Wähle dein Passwort", newPasswordDone: "Passwort gespeichert. Du kannst dich jetzt auch in der App auf dem Home-Bildschirm damit anmelden.", savePassword: "Passwort speichern", skip: "Überspringen", continue: "Weiter", emailFirst: "Gib zuerst deine E-Mail ein.", alreadyRegistered: "Für diese E-Mail gibt es schon ein Konto. Wähle „Anmelden“.", confirmEmailOn: "Konto angelegt, aber Supabase verlangt noch eine E-Mail-Bestätigung. Schalte in Supabase „Confirm email“ aus und melde dich dann an.", codeWrong: "Der Code hat nicht funktioniert. Prüfe ihn oder fordere einen neuen an.", welcome: "Willkommen bei Nestly", signedInAs: "Angemeldet als {email}",
  startFamily: "Familie gründen", haveCode: "Ich habe einen Code", familyName: "Familienname", familyNamePh: "Familie Müller",
  inviteCode: "Einladungscode", yourName: "Dein Name", yourNamePh: "Mama, Papa, Alex…", yourColour: "Deine Farbe",
  oneMoment: "Einen Moment…", createFamily: "Familie anlegen", joinFamily: "Familie beitreten", language: "Sprache", reminders: "Erinnerungen", remindersHelp: "Eine Mitteilung auf diesem Handy 30 Minuten vor Terminen, um 7:00 Uhr bei ganztägigen Terminen und um 17:00 Uhr bei offenen Aufgaben.", remindersOn: "Erinnerungen einschalten", remindersOff: "Erinnerungen ausschalten", remindersAreOn: "Erinnerungen sind für dieses Handy an.", remindersOnTest: "Erinnerungen sind an 🎉", remindersHomeScreen: "Öffne Nestly über das Symbol auf dem Home-Bildschirm, um Erinnerungen einzuschalten. In Safari funktionieren sie auf dem iPhone nicht.", remindersDenied: "Mitteilungen sind blockiert. Erlaube sie in den iPhone-Einstellungen unter Mitteilungen > Nestly.", remindersNotReady: "Erinnerungen werden gerade eingerichtet. Bitte versuch es in 5 Minuten noch einmal.",
  goodMorning: "Guten Morgen", goodAfternoon: "Guten Tag", goodEvening: "Guten Abend",
  nothingElseToday: "Heute steht nichts mehr an.", tomorrow: "Morgen", myTodos: "Meine To-dos", from: "von {name}",
  choresToDo: "Offene Aufgaben", allChoresDone: "Alle Aufgaben erledigt 🎉", forYou: "{n} für dich",
  shopping: "Einkauf", shoppingEmpty: "Die Einkaufsliste ist leer.",
  lists: "Listen", newList: "+ Neue Liste", newListPh: "Name der Liste, z. B. Urlaubspacken",
  addShoppingPh: "Milch, Brot hinzufügen…", addPh: "Etwas hinzufügen…", addTo: "Zu {list} hinzufügen",
  forLabel: "Für:", onlyMine: "Nur meine", nothingHere: "Noch leer. Füge oben den ersten Eintrag hinzu.",
  allDone: "Alles erledigt 🎉", done: "Erledigt", clearDone: "Erledigte löschen", deleteList: "Diese Liste löschen", renameList: "Liste umbenennen", edit: "Bearbeiten",
  confirmDeleteList: "Die Liste „{name}“ mit allen Einträgen löschen?", forName: "für {name}",
  addedBy: "hinzugefügt von {name}", forWhom: "Für wen?", assign: "Jemandem zuweisen", remove: "{text} entfernen",
  listShopping: "Einkauf", listTodo: "To-do",
  chores: "Aufgaben", addChore: "+ Aufgabe", noChoresParent: "Noch keine Aufgaben. Leg die erste an, z. B. „Spülmaschine ausräumen“.",
  noChores: "Noch keine Aufgaben.", everyDay: "Jeden Tag", everyWeek: "Jede Woche", once: "Einmalig",
  yourTurn: "Du bist dran", theirTurn: "{name} ist dran", allChoresNow: "Alles erledigt für heute 🎉",
  doneBy: "von {name}", someone: "jemandem", parentsManage: "Eltern legen Aufgaben an. Du kannst sie abhaken.",
  markDone: "{title} als erledigt markieren", undo: "{title} rückgängig", editChore: "Aufgabe bearbeiten",
  newChore: "Neue Aufgabe", whatToDo: "Was ist zu tun?", whatToDoPh: "Spülmaschine ausräumen", howOften: "Wie oft?",
  whoTurns: "Wer wechselt sich ab?", whoTurnsHint: "(in der Reihenfolge des Antippens; keiner = alle)",
  saveChore: "Aufgabe anlegen", deleteChore: "Aufgabe löschen", confirmDelete: "„{name}“ löschen?",
  calendar: "Kalender", addEvent: "+ Termin", everyone: "Alle", prevWeek: "Vorige Woche", nextWeek: "Nächste Woche",
  today: "Heute", nothingPlanned: "Nichts geplant. Tippen, um etwas einzutragen.", comingUp: "Demnächst",
  editEvent: "Termin bearbeiten", newEvent: "Neuer Termin", whatsHappening: "Was steht an?", who: "Wer",
  date: "Datum", allDay: "Ganztägig", fromTime: "Von", toTime: "Bis", repeat: "Wiederholen", never: "Nie",
  where: "Wo? (optional)", notes: "Notizen (optional)", saveEvent: "Termin speichern", deleteEvent: "Termin löschen",
  confirmDeleteRepeats: "„{name}“ und alle Wiederholungen löschen?", onlyThis: "Nur dieser Termin", allInSeries: "Alle Termine der Serie", deleteThisOne: "Nur diesen Termin löschen", confirmDeleteOne: "„{name}“ nur an diesem Tag löschen?",
  members: "Mitglieder", inviteSomeone: "Jemanden einladen",
  inviteHelp: "Erstelle einen Code. Die Person meldet sich bei Nestly an und wählt „Ich habe einen Code“. Codes gelten einmal und 7 Tage lang.",
  inviteParent: "Elternteil einladen", inviteTeen: "Teen einladen", parentCode: "Einladungscode (Elternteil)",
  teenCode: "Einladungscode (Teen)", languageHelp: "Ändert die App nur für dich.",
};

const DICTS: Record<Lang, Dict> = { en, de };
const STORAGE_KEY = "nestly.lang";

function detect(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in DICTS) return saved as Lang;
  } catch { /* private mode */ }
  const nav = typeof navigator !== "undefined" ? navigator.language.slice(0, 2) : "en";
  return (nav in DICTS ? nav : "en") as Lang;
}

interface I18n {
  lang: Lang;
  locale: string;
  t: (key: Key, vars?: Record<string, string | number>) => string;
  setLang: (l: Lang) => Promise<void>;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  // Device default first, then the person's saved choice from their account (follows them across devices).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only values, unknown during prerender
    setLangState(detect());
    if (!supabaseConfigured) return;
    const apply = (l: unknown) => {
      if (typeof l === "string" && l in DICTS) {
        setLangState(l as Lang);
        try { localStorage.setItem(STORAGE_KEY, l); } catch { /* ignore */ }
      }
    };
    supabase().auth.getSession().then(({ data }) => apply(data.session?.user.user_metadata?.lang));
    const { data: sub } = supabase().auth.onAuthStateChange((_e, s) => apply(s?.user.user_metadata?.lang));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setLang = useCallback(async (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(STORAGE_KEY, l); } catch { /* ignore */ }
    if (supabaseConfigured) {
      const { data } = await supabase().auth.getSession();
      if (data.session) await supabase().auth.updateUser({ data: { lang: l } });
    }
  }, []);

  const t = useCallback((key: Key, vars?: Record<string, string | number>) => {
    let s = DICTS[lang][key] ?? en[key];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  }, [lang]);

  const locale = LANGS.find((x) => x.code === lang)!.locale;
  return <Ctx.Provider value={{ lang, locale, t, setLang }}>{children}</Ctx.Provider>;
}

export function useT(): I18n {
  const c = useContext(Ctx);
  if (!c) throw new Error("useT must be used inside I18nProvider");
  return c;
}

/** Display name for the two built-in lists, which are stored in English. */
export function listName(name: string, kind: string, t: I18n["t"]): string {
  if (kind === "shopping" && name === "Shopping") return t("listShopping");
  if (kind === "todo" && name === "To do") return t("listTodo");
  return name;
}

export { DICTS };
