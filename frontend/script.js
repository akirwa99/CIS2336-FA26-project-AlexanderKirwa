/* =============================================================
   Cougar Commons — UH Sugar Land Student Center
   script.js: all the client-side JavaScript, shared by every page.
   Developer: Alexander Kirwa · CIS 2336 · Fall 2026

   Each page has <body data-page="..."> and this file runs what that page needs:
     every page  -> the menu (built from NAV_ITEMS) and image fallbacks
     home        -> hours with "Open now" and the Next Shuttle panel
     spaces      -> filter the rooms by group size
     booking     -> booking form: checks, live availability, send to the server
     faq         -> questions that open and close, plus a search filter
     reference   -> tabs and "copy prompt" buttons
   ============================================================= */
"use strict";

/* =============================================================
   1. SITE DATA
   ============================================================= */

// The menu on every page is built from this list (see buildMenu below).
const NAV_ITEMS = [
  { label: "Home",        href: "index.html",       page: "home" },
  { label: "Spaces",      href: "spaces.html",      page: "spaces" },
  { label: "Book a Room", href: "roombooking.html", page: "booking" },
  { label: "FAQ",         href: "FAQ.html",         page: "faq" },
  { label: "References",  href: "reference.html",   page: "reference" }
];

// Building hours (0 = Sunday), whole hours on a 24-hour clock.
// The server (backend/app.js) uses the same table for bookings.
const HOURS = {
  0: null,
  1: { open: 7, close: 22 },
  2: { open: 7, close: 22 },
  3: { open: 7, close: 22 },
  4: { open: 7, close: 22 },
  5: { open: 7, close: 20 },
  6: { open: 10, close: 18 }
};
const HOURS_TABLE = [
  { label: "Monday – Thursday", days: [1, 2, 3, 4] },
  { label: "Friday",            days: [5] },
  { label: "Saturday",          days: [6] },
  { label: "Sunday",            days: [0] }
];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// The two campus shuttles. Times come from a schedule (no live GPS).
// Estimated arrival = scheduled arrival + extra time when rush-hour traffic is likely.
// Morning traffic heads INTO Houston (Sugar Land -> Main) and evening traffic heads OUT
// (Main -> Sugar Land), so each shuttle has its own rush-hour window.
const SHUTTLE = {
  days: [1, 2, 3, 4, 5],  // Monday–Friday
  tripMinutes: 35,        // scheduled travel time between the campuses
  rushDelay: 20,          // extra minutes when a trip runs into rush hour
  routes: [
    {
      name: "Shuttle 1", from: "UH Main Campus", to: "UH Sugar Land", toShort: "Sugar Land",
      rush: [["15:30", "18:30"]],
      departs: ["07:00", "07:30", "08:00", "08:45", "09:30", "10:15", "11:00", "11:45", "12:30", "13:15", "14:00",
                "14:45", "15:30", "16:00", "16:30", "17:00", "17:30", "18:15", "19:00", "19:45", "20:30"]
    },
    {
      name: "Shuttle 2", from: "UH Sugar Land", to: "UH Main Campus", toShort: "Main Campus",
      rush: [["06:30", "09:00"]],
      departs: ["06:45", "07:15", "07:45", "08:15", "09:00", "09:45", "10:30", "11:15", "12:00", "12:45", "13:30",
                "14:15", "15:00", "15:45", "16:30", "17:15", "18:00", "18:45", "19:30", "20:15", "21:00", "21:45", "22:15"]
    }
  ]
};

// Photos for the room box on the booking page (room details come from the server)
const ROOM_PHOTOS = {
  r1: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=800&q=70",
  r2: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=70",
  r3: "https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=800&q=70",
  r4: "https://images.unsplash.com/photo-1431540015161-0bf868a2d407?auto=format&fit=crop&w=800&q=70",
  r5: "https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=800&q=70"
};

/* =============================================================
   2. HELPERS
   ============================================================= */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const pad = (n) => String(n).padStart(2, "0");
const toDateString = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// clock(14, 5) -> "2:05 p.m."
function clock(hours, minutes = 0) {
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${h12}:${pad(minutes)} ${hours >= 12 && hours < 24 ? "p.m." : "a.m."}`;
}
const clockOf = (date) => clock(date.getHours(), date.getMinutes());
const hourLabel = (h) => clock(h, 0);
const shortHour = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? "p.m." : "a.m."}`;

// rangeLabel(14, 16) -> "2:00–4:00 p.m."
function rangeLabel(start, end) {
  const a = hourLabel(start), b = hourLabel(end);
  return a.slice(-4) === b.slice(-4) ? `${a.slice(0, -5)}–${b}` : `${a}–${b}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// The current time. For testing, the homepage accepts ?now=2026-12-03T16:05
// so you can see rush hour (or a weekend) at any time of day.
function getNow() {
  const fake = new URLSearchParams(location.search).get("now");
  if (fake) {
    const date = new Date(fake);
    if (!isNaN(date)) return date;
  }
  return new Date();
}

function toast(message) {
  let el = $(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(el.timer);
  el.timer = setTimeout(() => el.classList.remove("show"), 2200);
}

// Photos are hosted remotely. If one can't load, show a branded color block instead of a broken icon.
function handleImageFallbacks() {
  $$("img").forEach((img) => {
    const fail = () => img.classList.add("img-fallback");
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) fail();
    else img.addEventListener("error", fail);
  });
}

/* =============================================================
   3. MENU (every page): built with JavaScript from NAV_ITEMS
   ============================================================= */
function buildMenu() {
  const nav = $("#site-nav");
  const toggle = $("#nav-toggle");
  if (!nav) return;

  const list = document.createElement("ul");
  list.className = "nav-list";
  NAV_ITEMS.forEach((item) => {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.className = "nav-link";
    link.href = item.href;
    link.textContent = item.label;
    if (item.page === document.body.dataset.page) link.setAttribute("aria-current", "page");
    li.appendChild(link);
    list.appendChild(li);
  });
  nav.replaceChildren(list); // replaces the plain <noscript> menu

  // Phone-sized screens: the ☰ button opens and closes the menu
  const setOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    nav.classList.toggle("is-open", open);
  };
  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("is-open")) { setOpen(false); toggle.focus(); }
  });
  document.addEventListener("click", (e) => {
    if (nav.classList.contains("is-open") && !nav.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
  });
  window.matchMedia("(min-width: 861px)").addEventListener("change", (mq) => { if (mq.matches) setOpen(false); });
}

/* =============================================================
   4. HOME: hours with "Open now", and the Next Shuttle panel
   ============================================================= */
function openStatus(now) {
  const today = HOURS[now.getDay()];
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (today && minutes >= today.open * 60 && minutes < today.close * 60) {
    return { open: true, text: `Open now · closes at ${hourLabel(today.close)}` };
  }
  for (let i = 0; i < 8; i++) {
    const day = new Date(now);
    day.setDate(day.getDate() + i);
    const hours = HOURS[day.getDay()];
    if (!hours || (i === 0 && minutes >= hours.open * 60)) continue;
    const when = i === 0 ? "today" : i === 1 ? "tomorrow" : DAY_NAMES[day.getDay()];
    return { open: false, text: `Closed now · opens ${when} at ${hourLabel(hours.open)}` };
  }
  return { open: false, text: "Closed now" };
}

function renderHours(now) {
  const status = openStatus(now);

  const pill = $("#status-pill");
  if (pill) {
    pill.classList.toggle("is-open", status.open);
    pill.classList.toggle("is-closed", !status.open);
    $("#status-text").textContent = status.text;
  }

  const body = $("#hours-body");
  if (body) {
    body.innerHTML = HOURS_TABLE.map((row) => {
      const hours = HOURS[row.days[0]];
      const isToday = row.days.includes(now.getDay());
      const badge = isToday
        ? `<span class="pill ${status.open ? "pill-green" : "pill-slate"}">${status.open ? "Open now" : "Closed now"}</span>`
        : "";
      return `<tr${isToday ? ' class="is-today"' : ""}>
        <th scope="row">${row.label}${isToday ? '<span class="visually-hidden"> (today)</span>' : ""}${badge}</th>
        <td>${hours ? `${hourLabel(hours.open)} – ${hourLabel(hours.close)}` : "Closed"}</td>
      </tr>`;
    }).join("");
  }
}

// Scheduled and estimated arrival for one trip
function tripFor(route, departure) {
  const depart = departure.getHours() * 60 + departure.getMinutes();
  const arrive = depart + SHUTTLE.tripMinutes;
  const delayed = route.rush.some(([from, to]) => depart < minutesOf(to) && arrive > minutesOf(from));
  const scheduled = new Date(departure.getTime() + SHUTTLE.tripMinutes * 60000);
  const estimated = new Date(scheduled.getTime() + (delayed ? SHUTTLE.rushDelay : 0) * 60000);
  return { departure, scheduled, estimated, delayed };
}

// The next few trips from "now" (looks ahead past weekends)
function upcomingTrips(route, now, count) {
  const trips = [];
  for (let i = 0; i < 8 && trips.length < count; i++) {
    const day = startOfDay(now);
    day.setDate(day.getDate() + i);
    if (!SHUTTLE.days.includes(day.getDay())) continue;
    for (const time of route.departs) {
      const departure = new Date(day);
      departure.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)), 0, 0);
      if (departure >= now && trips.length < count) trips.push(tripFor(route, departure));
    }
  }
  return trips;
}

function whenText(departure, now) {
  const days = Math.round((startOfDay(departure) - startOfDay(now)) / 86400000);
  if (days === 0) {
    const minutes = Math.round((departure - now) / 60000);
    if (minutes <= 1) return "leaving now";
    return minutes < 60 ? `in ${minutes} min` : "today";
  }
  return days === 1 ? "tomorrow" : DAY_NAMES[departure.getDay()];
}

function shuttleCard(route, now) {
  const [next, ...later] = upcomingTrips(route, now, 4);
  if (!next) return "";
  const laterSameDay = later.filter((t) => startOfDay(t.departure).getTime() === startOfDay(next.departure).getTime());
  const status = next.delayed
    ? '<span class="pill pill-amber">Traffic delay likely</span>'
    : '<span class="pill pill-green">On time</span>';

  return `
    <article class="shuttle-card">
      <div class="shuttle-head">
        <h4>${route.name} · to ${route.toShort}</h4>
        ${status}
      </div>
      <p class="shuttle-depart">Leaves ${route.from} at <strong class="mono">${clockOf(next.departure)}</strong>
        <span class="muted">(${whenText(next.departure, now)})</span></p>
      <div class="shuttle-times">
        <div class="time-block">
          <span class="time-label">Scheduled arrival</span>
          <span class="time-value mono">${clockOf(next.scheduled)}</span>
        </div>
        <div class="time-block">
          <span class="time-label">Est. arrival</span>
          <span class="time-value mono ${next.delayed ? "est-delay" : "est-ok"}">${clockOf(next.estimated)}</span>
          ${next.delayed ? `<span class="time-note">+${SHUTTLE.rushDelay} min for traffic</span>` : ""}
        </div>
      </div>
      ${laterSameDay.length ? `<p class="shuttle-later">Then ${laterSameDay.map((t) => `<span class="mono">${clockOf(t.departure)}</span>`).join(" · ")}</p>` : ""}
    </article>`;
}

// "Know the last shuttle back to main campus" (persona: Daniel)
function lastShuttleText(now) {
  const back = SHUTTLE.routes[1];
  if (!SHUTTLE.days.includes(now.getDay())) return "No shuttles on weekends. Service starts again Monday morning.";
  const lastTime = back.departs[back.departs.length - 1];
  const last = startOfDay(now);
  last.setHours(Number(lastTime.slice(0, 2)), Number(lastTime.slice(3, 5)));
  return last >= now
    ? `Last shuttle back to Main Campus today: <strong class="mono">${clockOf(last)}</strong>`
    : "Today's last shuttle to Main Campus has left.";
}

function renderShuttles(now) {
  const cards = $("#shuttle-cards");
  if (!cards) return;
  cards.innerHTML = SHUTTLE.routes.map((route) => shuttleCard(route, now)).join("");
  $("#shuttle-last").innerHTML = lastShuttleText(now);

  const demo = $("#demo-note");
  const usingDemoTime = new URLSearchParams(location.search).has("now");
  demo.hidden = !usingDemoTime;
  if (usingDemoTime) {
    demo.textContent = `Demo time: ${now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}, ${clockOf(now)}`;
  }
}

// Full weekday schedule, shown when "View full schedule" is opened
function renderSchedule() {
  const box = $("#schedule-tables");
  if (!box) return;
  const monday = new Date(2026, 0, 5); // any weekday works; the schedule is the same Monday–Friday
  box.innerHTML = SHUTTLE.routes.map((route) => {
    const rows = route.departs.map((time) => {
      const departure = new Date(monday);
      departure.setHours(Number(time.slice(0, 2)), Number(time.slice(3, 5)));
      const trip = tripFor(route, departure);
      return `<tr${trip.delayed ? ' class="is-delayed"' : ""}>
        <td>${clockOf(departure)}</td><td>${clockOf(trip.scheduled)}</td>
        <td>${clockOf(trip.estimated)}${trip.delayed ? '<span class="visually-hidden"> (traffic delay likely)</span>' : ""}</td>
      </tr>`;
    }).join("");
    return `<div>
      <h4>${route.name}: ${route.from} → ${route.to}</h4>
      <table class="schedule-table">
        <thead><tr><th scope="col">Departs</th><th scope="col">Scheduled</th><th scope="col">Est. arrival</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }).join("");
}

function initHome() {
  const update = () => {
    const now = getNow();
    renderHours(now);
    renderShuttles(now);
  };
  update();
  renderSchedule();
  setInterval(update, 30000); // keep "Open now" and the next shuttle up to date
}

/* =============================================================
   5. SPACES: filter the five rooms by group size
   ============================================================= */
function initSpaces() {
  const chips = $$("#room-filters .chip");
  const cards = $$("#room-grid .room-card");
  const tests = {
    all: () => true,
    small: (seats) => seats <= 4,
    medium: (seats) => seats >= 5 && seats <= 8,
    large: (seats) => seats >= 9,
    quiet: (seats, quiet) => quiet
  };

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      let shown = 0;
      cards.forEach((card) => {
        const match = tests[chip.dataset.filter](Number(card.dataset.seats), card.dataset.quiet === "true");
        card.hidden = !match;
        if (match) shown++;
      });
      $("#room-count").textContent = `Showing ${shown} of ${cards.length} rooms`;
    });
  });
}

/* =============================================================
   6. BOOK A ROOM
   - Checks every field in the browser and shows a red message under it
     (nothing the student typed gets erased)
   - Shows live availability for the room and date (GET /api/availability)
   - Sends the booking to the server (POST /api/bookings) and shows
     the confirmation or the decline on the page
   ============================================================= */
function initBooking() {
  const form = $("#booking-form");
  if (!form) return;

  const f = {
    fullName: $("#fullName"), psid: $("#psid"), email: $("#email"),
    roomId: $("#roomId"), partySize: $("#partySize"),
    date: $("#date"), startTime: $("#startTime"), duration: $("#duration"),
    purpose: $("#purpose"), notes: $("#notes"), agree: $("#agree")
  };
  const FIELD_ORDER = Object.keys(f);
  const submitBtn = $("#submit-btn");
  const summary = $("#error-summary");
  const result = $("#result");
  const grid = $("#slot-grid");
  const slotStatus = $("#slot-status");
  const inlineStatus = $("#inline-status");
  const counter = $("#notes-count");
  const photo = $("#room-photo");

  const rooms = {};          // filled in from GET /api/rooms
  let hoursByDay = HOURS;    // replaced by the server's copy
  let maxDaysAhead = 14;
  let latestCheck = 0;       // ignore availability answers that arrive out of order

  // ---------- Dates: today up to 14 days ahead ----------
  function setDateLimits() {
    const last = new Date();
    last.setDate(last.getDate() + maxDaysAhead);
    f.date.min = toDateString(new Date());
    f.date.max = toDateString(last);
  }
  setDateLimits();

  // ---------- Load rooms, hours and rules from the server ----------
  fetch("/api/rooms")
    .then((res) => { if (!res.ok) throw new Error("Server error"); return res.json(); })
    .then((data) => {
      data.rooms.forEach((room) => { rooms[room.id] = room; });
      hoursByDay = data.hours;
      maxDaysAhead = data.rules.maxDaysAhead;
      setDateLimits();
      const fromLink = new URLSearchParams(location.search).get("room"); // "Book this" on the Spaces page
      if (rooms[fromLink]) f.roomId.value = fromLink;
      fillStartTimes();
      showRoom();
      refreshAvailability();
    })
    .catch(() => {
      showSummary([["form", "The booking server isn't responding. Start it with “node backend/app.js”, then open http://localhost:8080/roombooking.html."]]);
    });

  // ---------- Start times follow the building hours for the chosen day ----------
  function hoursFor(dateText) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return undefined; // no date yet
    const day = new Date(dateText + "T00:00");
    return isNaN(day) ? undefined : hoursByDay[day.getDay()];   // null = closed
  }

  function fillStartTimes() {
    const hours = hoursFor(f.date.value);
    const keep = f.startTime.value;
    let options;
    if (hours === null) {
      options = '<option value="">Closed that day</option>';
    } else {
      const open = hours ? hours.open : 7;
      const close = hours ? hours.close : 22;
      options = '<option value="">Choose a time</option>';
      for (let h = open; h < close; h++) options += `<option value="${pad(h)}:00">${hourLabel(h)}</option>`;
    }
    f.startTime.innerHTML = options;
    if ($$("option", f.startTime).some((o) => o.value === keep)) f.startTime.value = keep;
  }

  // ---------- The checks (the server runs the same ones) ----------
  const nowMinutes = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
  const startHour = () => (f.startTime.value ? Number(f.startTime.value.slice(0, 2)) : null);

  const checks = {
    fullName(v) {
      v = v.trim().replace(/\s+/g, " ");
      if (!/^[A-Za-zÀ-ÖØ-öø-ÿ' .-]{2,60}$/.test(v) || v.split(" ").length < 2) return "Enter your first and last name.";
      return "";
    },
    psid(v) {
      if (!v.trim()) return "Enter your PSID.";
      return /^\d{7}$/.test(v.trim()) ? "" : "Your PSID is the 7-digit number on your Cougar Card.";
    },
    email(v) {
      if (!v.trim()) return "Enter your UH email.";
      return /^[a-z0-9._%+-]+@(cougarnet\.)?uh\.edu$/i.test(v.trim()) ? "" : "Enter a valid @uh.edu or @cougarnet.uh.edu address.";
    },
    roomId(v) {
      return v ? "" : "Choose one of the five rooms.";
    },
    partySize(v) {
      if (v.trim() === "") return "Enter how many people are coming.";
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1) return "Enter a whole number, 1 or more.";
      const room = rooms[f.roomId.value];
      if (room && n > room.seats) return `${room.name} seats ${room.seats}. Pick a bigger room or a smaller group.`;
      return "";
    },
    date(v) {
      if (!v) return "Pick a date.";
      if (hoursFor(v) === undefined) return "Enter a real date.";
      if (v < f.date.min) return "That date has already passed.";
      if (v > f.date.max) return `You can book up to ${maxDaysAhead} days ahead.`;
      if (hoursFor(v) === null) return "The Student Center is closed on Sundays.";
      return "";
    },
    startTime(v) {
      if (!v) return "Pick a start time.";
      if (f.date.value === toDateString(new Date()) && startHour() * 60 <= nowMinutes()) return "That time has already passed. Pick a later start.";
      return "";
    },
    duration(v) {
      if (!v) return "Pick how long you need.";
      const hours = hoursFor(f.date.value);
      if (hours && startHour() !== null && startHour() + Number(v) > hours.close) {
        return `That would go past closing time (${hourLabel(hours.close)}). Pick an earlier start or a shorter booking.`;
      }
      return "";
    },
    purpose(v) {
      return v ? "" : "Pick what the room is for.";
    },
    notes(v) {
      return v.length <= 200 ? "" : "Notes can be up to 200 characters.";
    },
    agree() {
      return f.agree.checked ? "" : "Please confirm you've read the room rules.";
    }
  };

  function setError(name, message) {
    const input = f[name];
    input.setAttribute("aria-invalid", message ? "true" : "false");
    input.closest(".field, .check-row").classList.toggle("has-error", Boolean(message));
    $(`#${name}-error`).textContent = message;
  }

  function check(name) {
    const message = checks[name](f[name].value);
    setError(name, message);
    return message;
  }

  // Typing fields: check when the student leaves the field, then re-check as they fix it.
  // Choice fields (lists, date, checkbox): check as soon as they change.
  FIELD_ORDER.forEach((name) => {
    const el = f[name];
    const typed = el.tagName === "TEXTAREA" || ["text", "email", "number"].includes(el.type);
    if (typed) {
      el.addEventListener("blur", () => {
        if (el.value !== "" || el.dataset.touched) check(name);
        el.dataset.touched = "true";
      });
      el.addEventListener("input", () => { if (el.getAttribute("aria-invalid") === "true") check(name); });
    } else {
      el.addEventListener("change", () => check(name));
    }
  });

  // Fields that depend on each other
  f.roomId.addEventListener("change", () => {
    if (f.partySize.value) check("partySize");
    showRoom();
    refreshAvailability();
  });
  f.date.addEventListener("change", () => {
    fillStartTimes();
    if (f.startTime.value) check("startTime");
    if (f.duration.value) check("duration");
    refreshAvailability();
  });
  f.startTime.addEventListener("change", () => {
    if (f.duration.value) check("duration");
    refreshAvailability();
  });
  f.duration.addEventListener("change", () => refreshAvailability());
  f.notes.addEventListener("input", () => { counter.textContent = `${f.notes.value.length} / 200`; });

  // ---------- Live availability box ----------
  photo.addEventListener("error", () => photo.classList.add("img-fallback"));

  function showRoom() {
    const room = rooms[f.roomId.value];
    if (!room) {
      photo.hidden = true;
      $("#room-title").textContent = "Pick a room";
      $("#room-meta").textContent = "Then pick a date to see which hours are free.";
      return;
    }
    photo.classList.remove("img-fallback");
    photo.src = ROOM_PHOTOS[room.id];
    photo.hidden = false;
    $("#room-title").textContent = `${room.name} (${room.code})`;
    $("#room-meta").textContent = `Seats ${room.seats} · ${room.features.join(" · ")}`;
  }

  // The message shows in the Live availability box, and next to the date/time fields on phones
  function setSlotStatus(kind, text) {
    [slotStatus, inlineStatus].forEach((el) => {
      el.classList.remove("is-ok", "is-bad", "is-wait");
      if (kind) el.classList.add(`is-${kind}`);
      el.textContent = text;
    });
  }

  async function refreshAvailability(focusTime) {
    const roomId = f.roomId.value;
    const date = f.date.value;
    const checkId = ++latestCheck;

    if (!rooms[roomId] || !date || checks.date(date)) {
      grid.innerHTML = "";
      if (!rooms[roomId]) setSlotStatus("", "Pick a room and a date to see free times.");
      else if (!date) setSlotStatus("", "Pick a date to see free times.");
      else setSlotStatus("bad", checks.date(date));
      return;
    }

    const query = new URLSearchParams({ room: roomId, date });
    if (f.startTime.value && f.duration.value) {
      query.set("start", f.startTime.value);
      query.set("duration", f.duration.value);
    }
    setSlotStatus("wait", "Checking…");

    try {
      const res = await fetch(`/api/availability?${query}`);
      const data = await res.json();
      if (checkId !== latestCheck) return; // a newer check has started
      if (!res.ok) throw new Error(data.error);
      renderSlots(data);
      if (focusTime) $(`.slot[data-time="${focusTime}"]`, grid)?.focus();
    } catch {
      if (checkId === latestCheck) setSlotStatus("bad", "Couldn't load free times. Is the server running?");
    }
  }

  function renderSlots(data) {
    if (!data.open) {
      grid.innerHTML = "";
      setSlotStatus("bad", data.message);
      return;
    }
    const start = startHour();
    const length = Number(f.duration.value) || 1;
    const words = { free: "free", booked: "already booked", past: "already passed" };

    grid.innerHTML = data.slots.map((slot) => {
      const hour = Number(slot.time.slice(0, 2));
      const picked = start !== null && hour >= start && hour < start + length;
      return `<button type="button" class="slot slot-${slot.status}${picked ? " is-picked" : ""}" data-time="${slot.time}"
        ${slot.status === "free" ? "" : "disabled"} aria-label="${slot.label}, ${words[slot.status]}${picked ? ", in your booking" : ""}">${shortHour(hour)}</button>`;
    }).join("");

    if (data.request) {
      const r = data.request;
      if (r.available) setSlotStatus("ok", `✓ ${r.label} is free. Press Check & Reserve to book it.`);
      else if (r.reason === "booked") setSlotStatus("bad", `✕ ${r.label} overlaps another booking. Pick a green time.`);
      else if (r.reason === "past") setSlotStatus("bad", `✕ ${r.label} has already started. Pick a later time.`);
      else setSlotStatus("bad", `✕ ${r.label} goes past closing time.`);
    } else {
      const free = data.slots.filter((s) => s.status === "free").length;
      setSlotStatus("", free
        ? `${free} free start ${free === 1 ? "time" : "times"} on this day. Tap a green time to pick it.`
        : "No free times left on this day. Try another date or room.");
    }
  }

  // Tap a green hour to use it as the start time
  grid.addEventListener("click", (e) => {
    const slot = e.target.closest(".slot");
    if (!slot || slot.disabled) return;
    f.startTime.value = slot.dataset.time;
    if (!f.duration.value) f.duration.value = "1";
    check("startTime");
    check("duration");
    refreshAvailability(slot.dataset.time);
  });

  // ---------- Error summary at the top of the form ----------
  function showSummary(problems) {
    const onlyServer = problems.length === 1 && problems[0][0] === "form";
    const count = problems.length;
    summary.innerHTML =
      `<h2 class="summary-title">${onlyServer ? "Something went wrong" : `Please fix ${count} ${count === 1 ? "thing" : "things"} before booking`}</h2><ul>` +
      problems.map(([name, message]) =>
        f[name] ? `<li><a href="#${name}">${escapeHtml(message)}</a></li>` : `<li>${escapeHtml(message)}</li>`).join("") +
      "</ul>";
    summary.hidden = false;
    summary.focus();
  }

  summary.addEventListener("click", (e) => {
    const link = e.target.closest("a");
    if (!link) return;
    e.preventDefault();
    const field = document.getElementById(link.getAttribute("href").slice(1));
    field.focus();
    field.scrollIntoView({ block: "center" });
  });

  // ---------- Send the booking (POST /api/bookings) ----------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    result.hidden = true;

    const problems = FIELD_ORDER.map((name) => [name, check(name)]).filter(([, message]) => message);
    if (problems.length) {
      showSummary(problems);
      return;
    }
    summary.hidden = true;

    const booking = {
      fullName: f.fullName.value,
      psid: f.psid.value.trim(),
      email: f.email.value.trim(),
      roomId: f.roomId.value,
      partySize: Number(f.partySize.value),
      date: f.date.value,
      startTime: f.startTime.value,
      duration: Number(f.duration.value),
      purpose: f.purpose.value,
      notes: f.notes.value,
      agree: f.agree.checked
    };

    submitBtn.disabled = true;
    submitBtn.textContent = "Checking…";
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(booking)
      });
      const data = await res.json();
      if (data.status === "confirmed") {
        showConfirmed(data.booking);
      } else if (data.reason === "invalid") {
        Object.entries(data.errors).forEach(([name, message]) => { if (f[name]) setError(name, message); });
        showSummary(Object.entries(data.errors));
      } else {
        showDeclined(data);
      }
    } catch {
      showSummary([["form", "We couldn't reach the booking server. Check that it's running, then try again."]]);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Check & Reserve";
      refreshAvailability();
    }
  });

  function showConfirmed(b) {
    result.className = "result result-ok";
    result.innerHTML = `
      <p class="result-title">✓ Reservation confirmed</p>
      <p><strong>${escapeHtml(b.roomName)} (${b.roomCode})</strong> · ${escapeHtml(b.dateLabel)} · ${escapeHtml(b.timeLabel)}</p>
      <p>Confirmation code <span class="code">${escapeHtml(b.code)}</span></p>
      <dl class="result-details">
        <dt>Name</dt><dd>${escapeHtml(b.name)}</dd>
        <dt>Party size</dt><dd>${b.partySize}</dd>
        <dt>Purpose</dt><dd>${escapeHtml(b.purpose)}</dd>
      </dl>
      <p class="small">Show this code at the welcome desk. The room is released if no one arrives within 15 minutes.</p>
      <button type="button" class="btn btn-secondary btn-small" data-action="new">Start a new booking</button>`;
    result.hidden = false;
    form.hidden = true;
    result.focus();
    result.scrollIntoView({ block: "start" });
  }

  function showDeclined(data) {
    const alt = data.alternatives || { times: [], rooms: [] };
    const times = alt.times.length
      ? `<p>Try one of these times instead:</p><div class="alt-list">${alt.times.map((t) =>
          `<button type="button" class="alt-chip" data-time="${t.startTime}">${escapeHtml(t.label)}</button>`).join("")}</div>`
      : "";
    const otherRooms = alt.rooms.length
      ? `<p>${alt.times.length ? "Or pick" : "Pick"} another room that fits your group at the same time:</p><div class="alt-list">${alt.rooms.map((r) =>
          `<button type="button" class="alt-chip" data-room="${r.id}">${escapeHtml(r.name)} (${r.code}) · seats ${r.seats}</button>`).join("")}</div>`
      : "";
    result.className = "result result-bad";
    result.innerHTML = `
      <p class="result-title">✕ ${escapeHtml(data.title)}</p>
      <p>${escapeHtml(data.message)}</p>
      ${times}${otherRooms}
      <p class="small">Nothing was booked, and your answers are still in the form below.</p>`;
    result.hidden = false;
    result.focus();
    result.scrollIntoView({ block: "start" });
  }

  // Buttons inside the confirmation / decline box
  result.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.dataset.action === "new") {
      form.reset();
      form.hidden = false;
      result.hidden = true;
      f.fullName.focus();
      return;
    }
    if (btn.dataset.time) {
      f.startTime.value = btn.dataset.time;
      check("startTime");
      check("duration");
    }
    if (btn.dataset.room) {
      f.roomId.value = btn.dataset.room;
      check("roomId");
      check("partySize");
      showRoom();
    }
    result.hidden = true;
    refreshAvailability();
    submitBtn.focus();
  });

  // Starting over clears the messages too
  form.addEventListener("reset", () => {
    setTimeout(() => { // wait until the browser has emptied the fields
      FIELD_ORDER.forEach((name) => { setError(name, ""); delete f[name].dataset.touched; });
      summary.hidden = true;
      counter.textContent = "0 / 200";
      fillStartTimes();
      showRoom();
      refreshAvailability();
    });
  });
}

/* =============================================================
   7. FAQ: questions open and close when clicked, plus a search filter
   ============================================================= */
function initFaq() {
  const items = $$(".faq-item");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function setOpen(item, open) {
    const button = $(".faq-trigger", item);
    const panel = $(".faq-panel", item);
    if ((button.getAttribute("aria-expanded") === "true") === open) return;
    button.setAttribute("aria-expanded", String(open));
    item.classList.toggle("is-open", open);
    clearTimeout(panel.timer);

    // Slide from the current height to the new height
    panel.hidden = false;
    panel.style.height = panel.offsetHeight + "px";
    void panel.offsetHeight; // make the browser notice the starting height
    panel.style.height = (open ? panel.scrollHeight : 0) + "px";

    panel.timer = setTimeout(() => {
      if (open) panel.style.height = "auto"; // let it grow if the window is resized
      else panel.hidden = true;
    }, reduceMotion.matches ? 0 : 320);
  }

  items.forEach((item) => {
    const button = $(".faq-trigger", item);
    const panel = $(".faq-panel", item);
    panel.hidden = true;
    panel.style.height = "0px";
    button.addEventListener("click", () => setOpen(item, button.getAttribute("aria-expanded") !== "true"));
  });

  // Up/Down arrow keys move between questions
  const buttons = items.map((item) => $(".faq-trigger", item));
  buttons.forEach((button) => {
    button.addEventListener("keydown", (e) => {
      const visible = buttons.filter((b) => !b.closest(".faq-item").hidden);
      const i = visible.indexOf(button);
      let next = null;
      if (e.key === "ArrowDown") next = visible[(i + 1) % visible.length];
      if (e.key === "ArrowUp") next = visible[(i - 1 + visible.length) % visible.length];
      if (e.key === "Home") next = visible[0];
      if (e.key === "End") next = visible[visible.length - 1];
      if (next) { e.preventDefault(); next.focus(); }
    });
  });

  // Search: hide questions that don't match the words typed
  const search = $("#faq-search");
  search.addEventListener("input", () => {
    const words = search.value.trim().toLowerCase();
    let shown = 0;
    items.forEach((item) => {
      const match = !words || item.textContent.toLowerCase().includes(words);
      item.hidden = !match;
      if (match) shown++;
    });
    $("#faq-empty").hidden = shown > 0;
    $("#faq-count").textContent = words ? `${shown} of ${items.length} questions match.` : "";
  });

  // Open a question straight from a link, e.g. FAQ.html#faq-3
  const target = location.hash && document.getElementById(location.hash.slice(1));
  if (target && target.closest(".faq-item")) setOpen(target.closest(".faq-item"), true);
}

/* =============================================================
   8. REFERENCES: tabs and "copy prompt" buttons
   ============================================================= */
function initReference() {
  const tabs = $$('[role="tab"]');
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));

  function select(tab, moveFocus) {
    tabs.forEach((t, i) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      panels[i].hidden = !on;
    });
    if (moveFocus) tab.focus();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === "Home") next = tabs[0];
      if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); select(next, true); }
    });
  });
  // Without JavaScript every section shows. With it, one tab at a time (reference.html#panel-media opens that tab).
  select(tabs.find((t) => `#${t.getAttribute("aria-controls")}` === location.hash) || tabs[0]);

  $$("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById(button.dataset.copy).textContent);
        toast("Prompt copied");
      } catch {
        toast("Copying isn't allowed in this browser");
      }
    });
  });
}

/* =============================================================
   START
   ============================================================= */
document.addEventListener("DOMContentLoaded", () => {
  buildMenu();
  handleImageFallbacks();
  const page = document.body.dataset.page;
  if (page === "home") initHome();
  if (page === "spaces") initSpaces();
  if (page === "booking") initBooking();
  if (page === "faq") initFaq();
  if (page === "reference") initReference();
});
