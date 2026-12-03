// =============================================================
//  Cougar Commons — UH Sugar Land Student Center
//  Back end: Node.js + Express
//  Developer: Alexander Kirwa (akkirwa@cougarnet.uh.edu)
//  CIS 2336 Web Application Development · Fall 2026
//
//  What this server does
//    1. Serves the web pages in /frontend
//    2. GET  /api/rooms          the five rooms, building hours and booking rules
//    3. GET  /api/availability   which hours a room is free or booked on a date
//    4. POST /api/bookings       checks a booking request, then confirms or declines it
//
//  Bookings are kept in a plain JavaScript object (`bookings` below).
//  Nothing is saved permanently: restarting the server clears them.
// =============================================================
"use strict";

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 8080;
const FRONTEND = path.join(__dirname, "..", "frontend");

// ---------- Middleware ----------
app.use(express.json());                          // JSON sent by fetch() in script.js
app.use(express.urlencoded({ extended: false })); // a normal form post (if JavaScript is off)
app.use(express.static(FRONTEND));                // index.html, styles.css, script.js, ...

// =============================================================
//  DATA
// =============================================================

// The five bookable rooms (from my Phase 1 content plan)
const ROOMS = {
  r1: { id: "r1", code: "R1", name: "Brazos Study Room",      seats: 4,  features: ["Whiteboard", "Window"] },
  r2: { id: "r2", code: "R2", name: "Sugar Land Pod",         seats: 2,  features: ["Monitor", "Quiet zone"] },
  r3: { id: "r3", code: "R3", name: "Collaboration Lab",      seats: 8,  features: ['65" display', "Movable tables"] },
  r4: { id: "r4", code: "R4", name: "Cougar Conference Room", seats: 12, features: ["Projector", "Conference phone"] },
  r5: { id: "r5", code: "R5", name: "Quiet Study Room",       seats: 6,  features: ["Silent policy", "Soft lighting"] }
};

// Building hours by day of the week (0 = Sunday), in whole hours on a 24-hour clock.
// Rooms can be booked only while the building is open. (script.js has the same table.)
const HOURS = {
  0: null,                     // Sunday: closed
  1: { open: 7, close: 22 },   // Monday     7:00 a.m. – 10:00 p.m.
  2: { open: 7, close: 22 },   // Tuesday
  3: { open: 7, close: 22 },   // Wednesday
  4: { open: 7, close: 22 },   // Thursday
  5: { open: 7, close: 20 },   // Friday     7:00 a.m. – 8:00 p.m.
  6: { open: 10, close: 18 }   // Saturday  10:00 a.m. – 6:00 p.m.
};

const RULES = {
  minHours: 1,       // 1–3 hours per reservation
  maxHours: 3,
  maxDaysAhead: 14,  // up to 14 days in advance
  purposes: ["Group study", "Individual study", "Project meeting", "Student organization meeting", "Online interview or exam", "Other"]
};

// The bookings "database": a JavaScript object in memory.
//   bookings[roomId][date] = [ { code, start, end, name, psid, email, partySize, purpose, notes, createdAt }, ... ]
// start and end are whole hours, so start 14 / end 16 means 2:00–4:00 p.m.
const bookings = {};
const usedCodes = new Set();

// =============================================================
//  HELPERS
// =============================================================
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pad = (n) => String(n).padStart(2, "0");

// Date -> "2026-12-03" (local time)
function toDateString(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "2026-12-03" -> Date at local midnight, or null if it isn't a real date
function parseDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str || "")) return null;
  const [y, m, d] = str.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null; // e.g. Feb 31
  return date;
}

function todayAtMidnight() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// "14:00" -> 14. Only whole hours are allowed, so "14:30" -> null
function hourFromTime(str) {
  const match = /^(\d{2}):00$/.exec(str || "");
  if (!match) return null;
  const hour = Number(match[1]);
  return hour <= 23 ? hour : null;
}
const timeFromHour = (h) => `${pad(h)}:00`;

// 14 -> "2:00 p.m."
function hourLabel(h) {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${h >= 12 && h < 24 ? "p.m." : "a.m."}`;
}

// (14, 16) -> "2:00–4:00 p.m."   (11, 13) -> "11:00 a.m.–1:00 p.m."
function rangeLabel(start, end) {
  const startPart = hourLabel(start);
  const endPart = hourLabel(end);
  const samePeriod = startPart.slice(-4) === endPart.slice(-4);
  return samePeriod ? `${startPart.slice(0, -5)}–${endPart}` : `${startPart}–${endPart}`;
}

// "2026-12-03" -> "Thu, Dec 3"
function dateLabel(str) {
  return parseDate(str).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function bookingsFor(roomId, date) {
  return (bookings[roomId] && bookings[roomId][date]) || [];
}

// Bookings that overlap the time range [start, end). Back-to-back is fine: 2–4 and 4–5 don't overlap.
function overlapping(list, start, end) {
  return list.filter((b) => start < b.end && end > b.start);
}

function isFree(roomId, date, start, end) {
  return overlapping(bookingsFor(roomId, date), start, end).length === 0;
}

// Has this hour on this date already started?
function hasStarted(date, hour) {
  const time = parseDate(date);
  time.setHours(hour, 0, 0, 0);
  return time <= new Date();
}

function newConfirmationCode() {
  let code;
  do { code = "UHSL-" + (1000 + Math.floor(Math.random() * 9000)); } while (usedCodes.has(code));
  usedCodes.add(code);
  return code;
}

// =============================================================
//  VALIDATION: the same rules as the form in script.js.
//  The browser checks first for quick feedback, but the server has the final say.
// =============================================================
function validateBooking(body) {
  const errors = {};
  const data = {};

  // Full name
  data.fullName = String(body.fullName || "").trim().replace(/\s+/g, " ");
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ' .-]{2,60}$/.test(data.fullName) || data.fullName.split(" ").length < 2) {
    errors.fullName = "Enter your first and last name.";
  }

  // PSID: 7 digits
  data.psid = String(body.psid || "").trim();
  if (!data.psid) errors.psid = "Enter your PSID.";
  else if (!/^\d{7}$/.test(data.psid)) errors.psid = "Your PSID is the 7-digit number on your Cougar Card.";

  // UH email
  data.email = String(body.email || "").trim().toLowerCase();
  if (!data.email) errors.email = "Enter your UH email.";
  else if (!/^[a-z0-9._%+-]+@(cougarnet\.)?uh\.edu$/.test(data.email)) errors.email = "Enter a valid @uh.edu or @cougarnet.uh.edu address.";

  // Room
  const room = ROOMS[body.roomId];
  data.roomId = room ? room.id : "";
  if (!room) errors.roomId = "Choose one of the five rooms.";

  // Party size: the group can't be bigger than the room
  const partyText = String(body.partySize ?? "").trim();
  data.partySize = Number(partyText);
  if (!partyText) errors.partySize = "Enter how many people are coming.";
  else if (!Number.isInteger(data.partySize) || data.partySize < 1) errors.partySize = "Enter a whole number, 1 or more.";
  else if (room && data.partySize > room.seats) errors.partySize = `${room.name} seats ${room.seats}. Pick a bigger room or a smaller group.`;

  // Date: today up to 14 days ahead, not on a closed day
  data.date = String(body.date || "");
  const day = parseDate(data.date);
  const today = todayAtMidnight();
  const lastDay = new Date(today);
  lastDay.setDate(lastDay.getDate() + RULES.maxDaysAhead);
  const hours = day ? HOURS[day.getDay()] : null;
  if (!data.date) errors.date = "Pick a date.";
  else if (!day) errors.date = "Enter a real date.";
  else if (day < today) errors.date = "That date has already passed.";
  else if (day > lastDay) errors.date = `You can book up to ${RULES.maxDaysAhead} days ahead.`;
  else if (!hours) errors.date = "The Student Center is closed on Sundays.";

  // Start time: on the hour, while the building is open, and not already started
  data.start = hourFromTime(body.startTime);
  if (!body.startTime) errors.startTime = "Pick a start time.";
  else if (data.start === null) errors.startTime = "Start times are on the hour, like 2:00 p.m.";
  else if (!errors.date && hours && (data.start < hours.open || data.start >= hours.close)) {
    errors.startTime = `On ${DAY_NAMES[day.getDay()]}s, rooms can be booked from ${hourLabel(hours.open)} to ${hourLabel(hours.close)}`;
  } else if (!errors.date && hours && hasStarted(data.date, data.start)) {
    errors.startTime = "That time has already passed. Pick a later start.";
  }

  // Duration: 1–3 hours, and it can't go past closing time
  data.duration = Number(body.duration);
  if (!Number.isInteger(data.duration) || data.duration < RULES.minHours || data.duration > RULES.maxHours) {
    errors.duration = `Pick how long you need (${RULES.minHours} to ${RULES.maxHours} hours).`;
  } else if (!errors.date && !errors.startTime && hours && data.start + data.duration > hours.close) {
    errors.duration = `That would go past closing time (${hourLabel(hours.close)}). Pick an earlier start or a shorter booking.`;
  }
  data.end = data.start + data.duration;

  // Purpose
  data.purpose = String(body.purpose || "");
  if (!RULES.purposes.includes(data.purpose)) errors.purpose = "Pick what the room is for.";

  // Notes (optional)
  data.notes = String(body.notes || "").trim();
  if (data.notes.length > 200) errors.notes = "Notes can be up to 200 characters.";

  // Agree to the room-use policy (true from fetch, "yes" from a normal form post)
  if (![true, "true", "on", "yes"].includes(body.agree)) errors.agree = "Please confirm you've read the room rules.";

  return { errors, data, room };
}

// ---------- Suggestions for a declined booking ----------
// Other start times for the same room, closest to the time that was asked for
function suggestTimes(roomId, date, start, duration) {
  const hours = HOURS[parseDate(date).getDay()];
  const options = [];
  for (let h = hours.open; h + duration <= hours.close; h++) {
    if (h !== start && !hasStarted(date, h) && isFree(roomId, date, h, h + duration)) options.push(h);
  }
  return options
    .sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || a - b)
    .slice(0, 3)
    .sort((a, b) => a - b);
}

// Other rooms that fit the group and are free at the same time (smallest first)
function suggestRooms(roomId, date, start, end, partySize) {
  return Object.values(ROOMS)
    .filter((r) => r.id !== roomId && r.seats >= partySize && isFree(r.id, date, start, end))
    .sort((a, b) => a.seats - b.seats)
    .slice(0, 2);
}

// A booking for this PSID that hasn't ended yet (rule: one active booking per PSID)
function activeBookingFor(psid) {
  const now = new Date();
  for (const roomId of Object.keys(bookings)) {
    for (const date of Object.keys(bookings[roomId])) {
      for (const b of bookings[roomId][date]) {
        const ends = parseDate(date);
        ends.setHours(b.end, 0, 0, 0);
        if (b.psid === psid && ends > now) return { ...b, roomId, date };
      }
    }
  }
  return null;
}

// =============================================================
//  ROUTES
// =============================================================

// GET /api/rooms: rooms, hours and rules (the booking page uses this to build itself)
app.get("/api/rooms", (req, res) => {
  res.json({ rooms: Object.values(ROOMS), hours: HOURS, rules: RULES });
});

// GET /api/availability?room=r3&date=2026-12-03
//   optional: &start=14:00&duration=2 to check one specific request
app.get("/api/availability", (req, res) => {
  const room = ROOMS[req.query.room];
  const day = parseDate(req.query.date);
  if (!room) return res.status(400).json({ error: "Unknown room. Use r1 to r5." });
  if (!day) return res.status(400).json({ error: "Send a date like 2026-12-03." });

  const date = toDateString(day);
  const hours = HOURS[day.getDay()];
  if (!hours) {
    return res.json({ room, date, open: false, message: "The Student Center is closed on Sundays.", slots: [], booked: [] });
  }

  const list = bookingsFor(room.id, date).slice().sort((a, b) => a.start - b.start);

  // One slot per hour the building is open
  const slots = [];
  for (let h = hours.open; h < hours.close; h++) {
    let status = "free";
    if (overlapping(list, h, h + 1).length) status = "booked";
    else if (hasStarted(date, h)) status = "past";
    slots.push({ time: timeFromHour(h), label: hourLabel(h), status });
  }

  const result = {
    room,
    date,
    open: true,
    hours: { open: timeFromHour(hours.open), close: timeFromHour(hours.close), label: `${hourLabel(hours.open)} – ${hourLabel(hours.close)}` },
    slots,
    booked: list.map((b) => ({ start: timeFromHour(b.start), end: timeFromHour(b.end), label: rangeLabel(b.start, b.end) }))
  };

  // Check one requested time range, if start + duration were sent
  const start = hourFromTime(req.query.start);
  const duration = Number(req.query.duration);
  if (start !== null && Number.isInteger(duration) && duration > 0) {
    const end = start + duration;
    let reason = null;
    if (start < hours.open || end > hours.close) reason = "outside-hours";
    else if (overlapping(list, start, end).length) reason = "booked";
    else if (hasStarted(date, start)) reason = "past";
    result.request = { start: timeFromHour(start), duration, label: rangeLabel(start, end), available: reason === null, reason };
  }

  res.json(result);
});

// POST /api/bookings: confirm (201) or decline (400 = form problems, 409 = room taken / PSID limit)
app.post("/api/bookings", (req, res) => {
  // fetch() sends JSON and gets JSON back; a plain form post (JavaScript off) gets a simple page back
  const reply = (status, payload) =>
    req.is("application/json") ? res.status(status).json(payload) : res.status(status).send(resultPage(payload));

  const { errors, data, room } = validateBooking(req.body || {});
  if (Object.keys(errors).length) {
    return reply(400, { status: "declined", reason: "invalid", title: "Please check the form", message: "Some answers need fixing. Nothing was booked.", errors });
  }

  // 1) Is the room free for the whole time?
  const conflicts = overlapping(bookingsFor(data.roomId, data.date), data.start, data.end).sort((a, b) => a.start - b.start);
  if (conflicts.length) {
    const times = suggestTimes(data.roomId, data.date, data.start, data.duration);
    const rooms = suggestRooms(data.roomId, data.date, data.start, data.end, data.partySize);
    return reply(409, {
      status: "declined",
      reason: "taken",
      title: "That time is already taken",
      message: `${room.name} is booked ${conflicts.map((b) => rangeLabel(b.start, b.end)).join(" and ")} on ${dateLabel(data.date)}.`,
      alternatives: {
        times: times.map((h) => ({ startTime: timeFromHour(h), label: rangeLabel(h, h + data.duration) })),
        rooms: rooms.map((r) => ({ id: r.id, code: r.code, name: r.name, seats: r.seats }))
      }
    });
  }

  // 2) One active booking per PSID
  const active = activeBookingFor(data.psid);
  if (active) {
    return reply(409, {
      status: "declined",
      reason: "limit",
      title: "You already have a booking",
      message: `PSID ${data.psid} already has ${ROOMS[active.roomId].name} on ${dateLabel(active.date)}, ${rangeLabel(active.start, active.end)} (code ${active.code}). Each PSID can hold one active booking at a time.`
    });
  }

  // 3) All good: save it in the bookings object
  const booking = {
    code: newConfirmationCode(),
    start: data.start,
    end: data.end,
    name: data.fullName,
    psid: data.psid,
    email: data.email,
    partySize: data.partySize,
    purpose: data.purpose,
    notes: data.notes,
    createdAt: new Date().toISOString()
  };
  if (!bookings[data.roomId]) bookings[data.roomId] = {};
  if (!bookings[data.roomId][data.date]) bookings[data.roomId][data.date] = [];
  bookings[data.roomId][data.date].push(booking);
  console.log(`Booked ${booking.code}: ${room.name}, ${data.date} ${rangeLabel(data.start, data.end)}, PSID ${data.psid}`);

  return reply(201, {
    status: "confirmed",
    title: "Reservation confirmed",
    booking: {
      code: booking.code,
      roomId: room.id,
      roomCode: room.code,
      roomName: room.name,
      date: data.date,
      dateLabel: dateLabel(data.date),
      startTime: timeFromHour(data.start),
      endTime: timeFromHour(data.end),
      timeLabel: rangeLabel(data.start, data.end),
      partySize: data.partySize,
      purpose: data.purpose,
      name: data.fullName
    }
  });
});

// Unknown API address -> JSON error
app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

// Unknown page -> simple "not found" page
app.use((req, res) => {
  res.status(404).send(simplePage("Page not found", `<h1>Page not found</h1><p>That page doesn't exist.</p><p><a class="btn btn-primary" href="/">Go to the homepage</a></p>`));
});

// =============================================================
//  HTML replies for a plain form post (used only if JavaScript is turned off)
// =============================================================
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function simplePage(title, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(title)} | Cougar Commons</title><link rel="stylesheet" href="/styles.css"></head><body><main class="container section narrow">${body}</main></body></html>`;
}

function resultPage(p) {
  let body = `<div class="result ${p.status === "confirmed" ? "result-ok" : "result-bad"}">`;
  body += `<p class="result-title">${p.status === "confirmed" ? "✓" : "✕"} ${escapeHtml(p.title)}</p>`;
  if (p.message) body += `<p>${escapeHtml(p.message)}</p>`;
  if (p.booking) {
    const b = p.booking;
    body += `<p><strong>${escapeHtml(b.roomName)} (${b.roomCode})</strong> · ${escapeHtml(b.dateLabel)} · ${escapeHtml(b.timeLabel)}</p>`;
    body += `<p>Confirmation code <span class="code">${escapeHtml(b.code)}</span></p>`;
  }
  if (p.errors) body += "<ul>" + Object.values(p.errors).map((e) => `<li>${escapeHtml(e)}</li>`).join("") + "</ul>";
  if (p.alternatives && p.alternatives.times.length) body += `<p>Free times: ${p.alternatives.times.map((t) => escapeHtml(t.label)).join(", ")}</p>`;
  body += `</div><p><a class="btn btn-primary" href="/roombooking.html">Back to Book a Room</a></p>`;
  return simplePage(p.title, body);
}

// =============================================================
//  DEMO BOOKINGS: a few bookings on the next open day,
//  so you can see a "declined" message right away.
//  (All between 10 a.m. and 6 p.m., so they also fit Saturday hours.)
// =============================================================
(function addDemoBookings() {
  const day = todayAtMidnight();
  do { day.setDate(day.getDate() + 1); } while (!HOURS[day.getDay()]);
  const date = toDateString(day);
  const demo = [
    { roomId: "r3", start: 10, end: 12 },
    { roomId: "r3", start: 14, end: 16 },
    { roomId: "r1", start: 16, end: 17 },
    { roomId: "r2", start: 11, end: 12 },
    { roomId: "r4", start: 13, end: 15 }
  ];
  demo.forEach((d, i) => {
    if (!bookings[d.roomId]) bookings[d.roomId] = {};
    if (!bookings[d.roomId][date]) bookings[d.roomId][date] = [];
    bookings[d.roomId][date].push({
      code: newConfirmationCode(), start: d.start, end: d.end, name: "Demo Booking", psid: `000000${i + 1}`,
      email: "demo@uh.edu", partySize: 2, purpose: "Group study", notes: "", createdAt: new Date().toISOString()
    });
  });
})();

// =============================================================
//  START
// =============================================================
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Cougar Commons is running at http://localhost:${PORT}`);
    console.log("Demo bookings were added for the next open day. Press Ctrl+C to stop.");
  });
}

module.exports = app;
