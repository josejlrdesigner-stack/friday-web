// Calendar tab — port of CalendarTab (Tabs.swift), EventRow / AllDayChips (ScheduleViews.swift),
// CalendarFilterButton / CalendarFilterView / AccessOffRow (Tabs.swift) and EventEditSheet (EditSheets.swift).
// Also exposes F.calKit (shared event pieces the Brief uses), F.openEventEdit and F.openCalendarFilter.
"use strict";
(() => {
  const { D, ui, esc } = F;

  // ------------------------------------------------------------ shared pieces
  const hexRGBA = (hex, a) => {
    const h = String(hex || "#767E8A").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
    if (Number.isNaN(n)) return `rgba(118,126,138,${a})`;
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };
  /** The event's calendar color (pending ones from the website carry only the calendar title). */
  function evColor(e) {
    if (e.color) return e.color;
    const c = F.calendars().find((c) => c.id === e.calendarID || c.title === e.calendar);
    return c?.color || "#767E8A";
  }
  const access = () => F.snap()?.access || {};
  const calendarAccess = () => access().calendar !== false;
  const remindersAccess = () => access().reminders !== false;
  /** store.events(on:) — everything overlapping that day. */
  function eventsOn(day, all = F.events()) {
    const a = D.start(day), b = D.add(a, 1);
    return all.filter((e) => e.start < b && e.end > a);
  }
  // by id; failing that (the id changed after a move or a sync), the same item at the same start shown on the button.
  // Never "any event of that item": for a repeating one that would be another occurrence or the series (QA 12-19 #11)
  const findEvent = (id, el) => {
    const hit = F.events().find((e) => e.id === id); if (hit || !el?.dataset?.item) return hit;
    const s = Number(el.dataset.s);
    return F.events().find((e) => e.itemID === el.dataset.item && Math.round(e.start / 1000) === s);
  };

  /** EventRow: time column + color bar + title/tags + location · calendar + chevron. Stacks the time when narrow. */
  function eventRow(e, now, dimPast = true) {
    const past = dimPast && e.end < now;
    const live = e.start <= now && e.end > now;
    const col = evColor(e);
    const start = D.time(e.start), end = D.time(e.end);
    const sub = e.location ? `${e.location} · ${e.calendar || ""}` : (e.calendar || "");
    // tinted block: the calendar color at 14% behind, a 3px solid bar on the left edge, dark ink text (Color spec 2026-11-18)
    return `<button type="button" class="plain press evrow evtint ${past ? "past" : ""}" data-act="cal-open-event" data-id="${esc(e.id)}"
        style="--evc:${past ? hexRGBA(col, 0.6) : hexRGBA(col, 1)};--evt:${hexRGBA(col, past ? 0.10 : 0.18)}"
        aria-label="${esc(`${e.title}, ${start} to ${end}${sub ? ", " + sub : ""}`)}">
      <span class="evrow-in">
        <span class="evtime"><span class="s">${esc(start)}</span><span class="e">${esc(end)}</span></span>
        <span class="evmain">
          <span class="evstack">${esc(start + " – " + end)}</span>
          <span class="evtitle"><span class="t">${esc(e.title)}</span>${past ? ui.tag("Ended") : ""}${live ? ui.tag("NOW", "ink") : ""}${e.pending && failedMap()[e.id] ? ui.tag("Not added", "attention") : ""}</span>
          <span class="evsub">${esc(sub)}</span>
        </span>
        ${F.icon("chevron.right", 'class="chev"')}
      </span>
    </button>`;
  }
  /** AllDayChips */
  function allDayChips(events) {
    if (!events.length) return "";
    return `<div class="v g8">${events.map((e) => { const col = evColor(e); return `<button type="button" class="plain press allday evtint" data-act="cal-open-event" data-id="${esc(e.id)}" style="--evc:${hexRGBA(col, 1)};--evt:${hexRGBA(col, 0.18)}">
      <span class="t13 ink2">All day</span><span class="t15 w6 ink ell">${esc(e.title)}</span></button>`; }).join("")}</div>`;
  }
  /** CalendarFilterButton: "Calendars" (+ "2/5" when some are hidden; neutral emphasis then). */
  function filterButton(labeled = false) {
    const all = F.calendars(), hidden = new Set(F.prefsHiddenCalendars());
    const total = all.length, shown = all.filter((c) => !hidden.has(c.id)).length;
    const some = shown < total;
    return `<button type="button" class="press calfilter ${some ? "some" : ""}" data-act="cal-filter" aria-label="Choose calendars, ${shown} of ${total} shown">
      ${F.icon("calendar")}<span class="lbl">${labeled ? "Choose calendars" : "Calendars"}</span>${some ? `<span>${shown}/${total}</span>` : ""}</button>`;
  }
  /** AccessOffRow — the Allow button lives on the iPhone; the web can only say so. */
  function accessOffRow(what) {
    return `<div class="card attention p16 accessoff"><span class="h g8 top c-attention t15 w5">${F.icon("exclamationmark.triangle.fill", 'class="wi"')}<span>${esc(what)} access is off, so nothing can show here.</span></span>
      <span class="t13 muted">Tap Allow in F.R.I.D.A.Y. on your iPhone.</span></div>`;
  }
  /** snapshot.failed: changes the iPhone couldn't carry out, shown where they belong. kinds = which command kinds to list. */
  const failedMap = () => F.snap()?.failed || {};
  // refusals stay until he taps OK, even after the queue has dropped the command (QA 12-20: the card vanished on the next change)
  const seenKey = "friday.calFailedSeen";
  const failSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(seenKey) || "[]")); } catch { return new Set(); } };
  function failedCard(kinds) {
    const f = failedMap(), cutoff = F.nowSec() - 3 * 86400, seen = failSeen();
    const words = { add_event: "Add event", update_event: "Change event", delete_event: "Delete event", add_todo: "Add to-do", update_todo: "Change to-do",
      complete_todo: "Check off", uncomplete_todo: "Uncheck", delete_todo: "Delete to-do", move_todo: "Move to-do", forward_todos: "Forward to-dos", set_franklin: "Set priority", renumber: "Renumber" };
    const todoTitle = (id) => F.todos().find((t) => t.id === id)?.title;
    const hits = Object.keys(f).map((id) => [id, F.sentCmd(id)]).filter(([id, c]) => c && !seen.has(id) && kinds.includes(c.kind) && (c.at || 0) > cutoff);
    if (!hits.length) return "";
    const rows = hits.map(([id, c]) => { const what = c.title || todoTitle(c.todoID) || ""; return `<li><span class="w6">${esc(words[c.kind] || c.kind)}${what ? ": " + esc(what) : ""}</span><br><span class="muted">${esc(f[id])}</span></li>`; });
    return `<div class="card attention p16 v g8 failedcard" role="status"><span class="h g8 top c-attention t15 w5">${F.icon("exclamationmark.triangle.fill", 'class="wi"')}<span>Your iPhone couldn't do ${rows.length === 1 ? "this change" : `these ${rows.length} changes`}.</span></span>
      <ul class="t13 ink">${rows.join("")}</ul>${ui.actbar([ui.btn({ label: "OK", kind: "small", act: "cal-failed-ok", data: { ids: hits.map(([id]) => id).join(",") } })])}</div>`;
  }
  F.on("cal-failed-ok", (el) => { const s = failSeen(); el.dataset.ids.split(",").forEach((i) => s.add(i)); try { localStorage.setItem(seenKey, JSON.stringify([...s].slice(-200))); } catch {} F.render(); });
  const EVENT_KINDS = ["add_event", "update_event", "delete_event"];
  const TODO_KINDS = ["add_todo", "update_todo", "complete_todo", "uncomplete_todo", "delete_todo", "move_todo", "forward_todos", "set_franklin", "renumber"];
  F.calKit = { failedCard, EVENT_KINDS, TODO_KINDS, failedMap, eventRow, allDayChips, filterButton, accessOffRow, eventsOn, evColor, hexRGBA, calendarAccess, remindersAccess, findEvent };

  F.on("cal-open-event", (el) => { const e = findEvent(el.dataset.id, el); if (e) openEventEdit(e); else F.toast("That event just changed. Tap it again in a moment."); });
  F.on("cal-filter", () => openCalendarFilter());

  // ------------------------------------------------------------ CalendarFilterView
  function openCalendarFilter() {
    const api = F.sheet({
      title: "Calendars", trailing: { label: "Done", act: "sheet-close" }, id: "calfilter",
      body: () => {
        const hidden = new Set(F.prefsHiddenCalendars());
        const groups = {};
        for (const c of F.calendars()) (groups[c.source || ""] ||= []).push(c);
        return `<div class="narrow v g16">
          <p class="t15 ink2">Choose which calendars F.R.I.D.A.Y. shows. Hidden calendars stay in your account; they just don't appear here or in her answers.</p>
          ${Object.keys(groups).sort().map((src) => {
            const cals = groups[src], allOn = cals.every((c) => !hidden.has(c.id));
            return `<div class="card edge calgroup v g4">
              <div class="h g8">${ui.label2(src)}<span class="sp"></span>${ui.btn({ label: allOn ? "Hide all" : "Show all", kind: "small", act: "calf-all", data: { src, on: allOn ? "0" : "1" } })}</div>
              ${cals.map((c) => `<label class="h g8 calf-row"><span class="dot" style="background:${esc(c.color || "#767E8A")}"></span>
                <span class="t16 grow ${hidden.has(c.id) ? "muted" : "ink"}">${esc(c.title)}${c.writable === false ? " " + ui.tag("Read-only") : ""}</span>
                <span class="switch"><input type="checkbox" role="switch" data-change="calf-one" data-id="${esc(c.id)}" ${hidden.has(c.id) ? "" : "checked"} aria-label="${esc(c.title)}"></span></label>`).join("")}
            </div>`;
          }).join("") || '<p class="t15 muted">No calendars yet. They come from your iPhone.</p>'}
        </div>`;
      },
    });
    api.refresh = api.update;
    return api;
  }
  async function setVisible(ids, visible) {
    const hidden = new Set(F.prefsHiddenCalendars());
    for (const id of ids) { if (visible) hidden.delete(id); else hidden.add(id); }
    await F.setPref("hiddenCalendars", [...hidden].join("\n"));
    F.refreshSheets();
  }
  F.on("calf-all", (el) => setVisible(F.calendars().filter((c) => (c.source || "") === el.dataset.src).map((c) => c.id), el.dataset.on === "1"));
  F.onChange("calf-one", (el) => { setVisible([el.dataset.id], el.checked).catch((e) => { F.toast("Couldn't do that: " + F.friendly(e.message)); F.refreshSheets(); }); });

  // ------------------------------------------------------------ EventEditSheet
  const localDT = (d) => `${D.key(d)}T${D.hhmm(d)}`;
  const parseDT = (v, allDay) => (v ? new Date(allDay ? v.slice(0, 10) + "T00:00" : v) : null);
  // Apple Calendar's popover fields (owner 12-21), the same choices as the app (EventDetails.swift)
  const ALERTS_TIMED = [[0, "At time of event"], [-300, "5 minutes before"], [-600, "10 minutes before"], [-900, "15 minutes before"],
    [-1800, "30 minutes before"], [-3600, "1 hour before"], [-7200, "2 hours before"], [-86400, "1 day before"], [-172800, "2 days before"]];
  const ALERTS_ALLDAY = [[32400, "On day of event (9 AM)"], [-54000, "1 day before (9 AM)"], [-140400, "2 days before (9 AM)"], [-572400, "1 week before (9 AM)"]];
  const REPEATS = [["never", "Never"], ["daily", "Every Day"], ["weekly", "Every Week"], ["weekly2", "Every 2 Weeks"], ["monthly", "Every Month"], ["yearly", "Every Year"], ["custom", "Custom"]];
  const NEVER = { freq: "never", interval: 1, endKind: "never", endDate: null, count: 10, complex: false };
  const alertChoices = (allDay) => (allDay ? ALERTS_ALLDAY : ALERTS_TIMED);
  const alertLabel = (o, allDay) => { const c = alertChoices(allDay).find(([x]) => Math.abs(x - o) < 1); if (c) return c[1];
    const m = Math.round(Math.abs(o) / 60), amt = m % 1440 === 0 ? `${m / 1440} day${m === 1440 ? "" : "s"}` : m % 60 === 0 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`;
    return o === 0 ? "At time of event" : `${amt} ${o < 0 ? "before" : "after"}`; };
  // a preset is HOW OFTEN; its end has its own End Repeat row (owner 12-22: it repeated forever)
  const repTag = (r) => (!r || r.freq === "never" ? "never" : r.complex ? "custom"
    : r.interval === 1 ? r.freq : r.freq === "weekly" && r.interval === 2 ? "weekly2" : "custom");
  const oneMonthAfter = (d) => { const x = new Date(d); x.setMonth(x.getMonth() + 1); return x; };
  const endOfDay = (d) => { const x = new Date(d); x.setHours(23, 59, 0, 0); return x; };
  const sameRep = (a, b) => { a = a || NEVER; b = b || NEVER; if (a.freq === "never" || b.freq === "never") return a.freq === b.freq;
    return a.freq === b.freq && a.interval === b.interval && a.endKind === b.endKind && (a.endKind !== "count" || a.count === b.count)
      && (a.endKind !== "date" || Math.abs((a.endDate || 0) - (b.endDate || 0)) < 86400) && !!a.complex === !!b.complex; };
  const sameAlerts = (a, b) => JSON.stringify([...(a || [])].sort((x, y) => x - y)) === JSON.stringify([...(b || [])].sort((x, y) => x - y));
  /** The video service a link belongs to, or "" (FaceTime, Zoom, Meet, Teams, Webex), same as the app's VideoLink. */
  function videoService(u) {
    const h = (() => { try { return new URL(u).host.toLowerCase(); } catch { return ""; } })();
    if (!h) return "";
    if (h.endsWith("facetime.apple.com")) return "FaceTime";
    if (h.endsWith("zoom.us") || h.endsWith("zoom.com")) return "Zoom";
    if (h === "meet.google.com") return "Google Meet";
    if (h.endsWith("teams.microsoft.com") || h.endsWith("teams.live.com")) return "Microsoft Teams";
    if (h.endsWith("webex.com")) return "Webex";
    return "";
  }
  let ev = null;   // the open sheet's state
  F.calendarOpenSheet = () => ev;

  function openEventEdit(event, opts = {}) {
    const cals = F.calendars();
    const writableCals = cals.filter((c) => c.writable !== false && !F.prefsHiddenCalendars().includes(c.id));
    const d = { title: "", location: "", allDay: false, start: new Date(), end: new Date(), calendar: "", notes: "", recurring: false, writable: true, links: [],
      kind: "event", url: "", alerts: [...ALERTS_TIMED.filter(([o]) => o === -900).map(([o]) => o)], alertsComplex: false, rep: { ...NEVER }, invitees: [], organizer: "" };
    if (event) {
      const cal = cals.find((c) => c.id === event.calendarID || c.title === event.calendar);
      Object.assign(d, { title: event.title || "", location: event.location || "", allDay: !!event.allDay, start: event.start, end: event.end,
        calendar: event.calendar || "", notes: event.notes || "", recurring: !!event.repeats, writable: cal ? cal.writable !== false : true,
        url: event.url || "", alerts: [...(event.alerts || [])].sort((a, b) => b - a), alertsComplex: !!event.alertsComplex,
        rep: event.repeatRule ? { ...NEVER, ...event.repeatRule } : (event.repeats ? { ...NEVER, freq: "daily", complex: true } : { ...NEVER }),
        invitees: event.invitees || [], organizer: event.organizer || "",
        // what this sheet showed, for the iPhone's "changed since?" check; `known` = the iPhone sent these fields (newer builds)
        base: { url: event.url || "", alerts: [...(event.alerts || [])], rep: event.repeatRule ? { ...NEVER, ...event.repeatRule } : null, known: event.alerts !== undefined } });
      const text = [d.notes, d.location].join("\n");
      d.links = [...new Set(text.match(/https?:\/\/[^\s<>"')]+/gi) || [])].slice(0, 8);
    } else {
      // today: the next full hour from NOW (a day passed in is often midnight → a 1:00 AM block in the past, 12-12)
      let start = new Date(Date.now() + 3600000); start.setMinutes(0, 0, 0);
      if (opts.day && !D.same(opts.day, new Date()) && opts.day > new Date()) start = new Date(opts.day.getFullYear(), opts.day.getMonth(), opts.day.getDate(), 9, 0);
      // Block time (a title handed in): the first free hour from there, half-hour steps, ending by 10 PM (12-12, same as the app)
      if (!(opts.start instanceof Date) && opts.title) {
        const limit = new Date(start); limit.setHours(22, 0, 0, 0);
        const busy = eventsOn(start).filter((e) => !e.allDay);
        for (let s = new Date(start); s.getTime() + 3600000 <= limit.getTime(); s = new Date(s.getTime() + 1800000)) {
          const e = new Date(s.getTime() + 3600000);
          if (!busy.some((x) => x.start < e && x.end > s)) { start = s; break; }
        }
      }
      if (opts.start instanceof Date) start = new Date(opts.start);   // a tapped slot on the time grid
      d.start = start; d.end = new Date(start.getTime() + 3600000);
      if (opts.title) d.title = opts.title;
      // his own calendar (named after him, like the app's default) else the first one he can write to
      d.calendar = (writableCals.find((c) => F.firstName() && c.title === F.firstName()) || writableCals[0] || { title: "" }).title;
    }
    const readOnly = !!event && !d.writable;
    ev = { event, d, readOnly, opts, busy: false, rep0: { ...d.rep } };
    const canSave = () => !!d.title.trim();
    const api = F.sheet({
      id: "event",
      title: () => (readOnly ? "Event" : event ? "Edit event" : ev?.d.kind === "reminder" ? "New reminder" : "New event"),
      leading: readOnly ? null : { label: "Cancel", act: "sheet-close" },
      trailing: () => (readOnly ? { label: "Done", act: "sheet-close" } : { label: event ? "Save" : "Add", act: "ev-save", disabled: !canSave(), busy: ev?.busy }),
      body: () => eventBody(),
      onClose: () => { ev = null; },
    });
    ev.api = api;
    // Esc with something typed asks first (same Keep/Discard as Compose); Cancel just closes
    const start0 = { title: d.title, location: d.location, notes: d.notes, url: d.url, alerts: [...d.alerts], rep: { ...d.rep } };
    api.guard = { dirty: () => !readOnly && (["title", "location", "notes", "url"].some((k) => d[k] !== start0[k]) || !sameAlerts(d.alerts, start0.alerts) || !sameRep(d.rep, start0.rep)),
      title: "Discard changes?", message: "You changed this but haven't saved it.", leave: "Discard changes", stay: "Keep editing",
      save: "Save changes", onSave: () => { const b = api.el.querySelector('.sheetbar [data-act="ev-save"]'); if (b && !b.disabled) b.click(); } };
    setTimeout(() => api.el.querySelector("#ev-title")?.focus(), 30);
    return api;
  }

  function eventBody() {
    const { d, readOnly, event } = ev;
    const dis = readOnly ? "disabled" : "";
    const rem = !event && d.kind === "reminder";
    const cals = F.calendars().filter((c) => c.writable !== false && !F.prefsHiddenCalendars().includes(c.id));
    const calOpts = cals.some((c) => c.title === d.calendar) ? cals : [{ title: d.calendar, color: "#767E8A" }, ...cals];
    const dt = (v) => (d.allDay ? D.key(v) : localDT(v));
    const type = d.allDay ? "date" : "datetime-local";
    const curCal = calOpts.find((c) => c.title === d.calendar);
    return `<div class="narrow form evsheet">
      ${readOnly ? `<div class="fsec"><div class="fgroup"><div class="frow"><span class="h g8 top t15 ink2" style="padding:8px 0">${F.icon("lock", 'class="wi"')}<span>This calendar is read-only (holidays, birthdays and subscribed calendars can't be changed here).</span></span></div></div></div>` : ""}
      ${event ? "" : `<div class="fsec">${ui.seg("ev-kind", [["event", "Event"], ["reminder", "Reminder"]], d.kind).replace('class="seg"', 'class="seg fit" aria-label="Add an event or a reminder"')}
        ${rem ? '<p class="ffoot">A reminder goes to your to-do list with this date. It doesn\'t block time on your calendar.</p>' : ""}</div>`}
      <div class="fsec"><div class="fgroup">
        <div class="frow"><input class="bare" id="ev-title" data-input="ev-field" data-k="title" placeholder="Title" aria-label="Title" value="${esc(d.title)}" ${dis}></div>
        ${rem ? "" : `<div class="frow"><input class="bare" id="ev-loc" data-input="ev-field" data-k="location" placeholder="Location" aria-label="Location" value="${esc(d.location)}" ${dis}></div>`}
        ${rem ? "" : videoRow(d, readOnly)}
      </div></div>
      <div class="fsec"><div class="fgroup">
        <label class="frow"><span class="lbl">All day</span><span class="switch"><input type="checkbox" role="switch" id="ev-allday" data-change="ev-allday" ${d.allDay ? "checked" : ""} ${dis}></span></label>
        <label class="frow"><span class="lbl">${rem ? "Date" : "Starts"}</span><input class="bare evdt" type="${type}" id="ev-start" data-change="ev-start" value="${dt(d.start)}" ${dis}></label>
        ${rem ? "" : `<label class="frow"><span class="lbl">Ends</span><input class="bare evdt" type="${type}" id="ev-end" data-change="ev-end" value="${dt(d.end)}" min="${dt(d.start)}" ${dis}></label>
        <label class="frow"><span class="lbl">Calendar</span>${readOnly ? `<span class="val">${esc(d.calendar)}</span>`
          : `<span class="h g8"><span class="dot" style="background:${esc(curCal?.color || "#767E8A")}"></span><span class="selfit" data-fit="${esc(d.calendar)}"><select class="bare" id="ev-cal" data-change="ev-cal">${calOpts.map((c) => `<option ${c.title === d.calendar ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></span></span>`}</label>`}
      </div>${(() => { // a gentle heads-up, never a block (owner 12-12, same as the app)
        if (rem || d.allDay || readOnly || !(d.end > d.start)) return "";
        const tm = (x) => x.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        const clash = F.events().filter((e) => !e.allDay && e.start < d.end && e.end > d.start && !(event && e.itemID === event.itemID && +e.start === +event.start)).sort((a, b) => a.start - b.start);
        return clash.length ? `<p class="ffoot ink2">Overlaps: ${esc(clash.slice(0, 2).map((e) => `${e.title} ${tm(e.start)}\u2013${tm(e.end)}`).join(", "))}${clash.length > 2 ? ` and ${clash.length - 2} more` : ""}</p>` : "";
      })()}${d.recurring && !readOnly ? '<p class="ffoot">This is a repeating event. When you save, you choose this event only or all future ones. A new repeat always applies from this event on.</p>' : ""}</div>
      ${rem ? "" : detailsBody(d, dis)}
      <div class="fsec"><p class="fhead">Notes</p><div class="fgroup">
        <div class="frow"><textarea class="bare" id="ev-notes" data-input="ev-field" data-k="notes" placeholder="Notes" aria-label="Notes" rows="3" ${dis}>${esc(d.notes)}</textarea></div>
        ${rem ? "" : `<div class="frow"><input class="bare" id="ev-url" type="url" data-input="ev-field" data-k="url" placeholder="URL" aria-label="URL" value="${esc(d.url)}" autocomplete="off" autocapitalize="off" spellcheck="false" ${dis}></div>`}
      </div></div>
      ${event && (d.invitees.length || d.organizer) ? `<div class="fsec"><p class="fhead">Invitees</p><div class="fgroup">
        ${d.organizer ? `<div class="frow"><span class="lbl">Organizer</span><span class="val">${esc(d.organizer)}</span></div>` : ""}
        ${d.invitees.map((x) => `<div class="frow"><span class="t15">${esc(x)}</span></div>`).join("")}</div>
        <p class="ffoot">Invitees can be changed only in Apple's Calendar app.</p></div>` : ""}
      ${event && d.links.length ? `<div class="fsec"><p class="fhead">Links</p><div class="fgroup">${d.links.map((u) => { let host = u; try { host = new URL(u).host.replace("www.", ""); } catch {} return `<div class="frow"><a class="evlink" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${F.icon("arrow.right", 'class="wi"')}${esc(host)}</a></div>`; }).join("")}</div>
        <p class="ffoot">Invitees, travel time and attachments can be changed only in Apple's Calendar app.</p></div>` : ""}
      ${event && !readOnly ? `<div class="fsec"><div class="fgroup evdel"><div class="frow"><button type="button" class="rowlink destructive" data-act="ev-delete">${F.icon("trash", 'class="wi"')}Delete event</button></div></div></div>` : ""}
    </div>`;
  }

  /** Video call: a FaceTime, Zoom, Meet… link in the URL is the call (nothing public creates a FaceTime link). */
  function videoRow(d, readOnly) {
    const svc = videoService(d.url);
    if (svc) return `<div class="frow"><span class="lbl">Video call</span><span class="h g8"><a class="evlink" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">Join ${esc(svc)}</a>
      ${readOnly ? "" : `<button type="button" class="btn" data-act="ev-video-remove" aria-label="Remove the ${esc(svc)} link">Remove</button>`}</span></div>`;
    if (readOnly) return "";
    return `<div class="frow"><span class="lbl">Video call</span><button type="button" class="btn" data-act="ev-video-paste">Paste a link</button></div>`;
  }
  function detailsBody(d, dis) {
    const tag = d.repCustom ? "custom" : repTag(d.rep), choices = alertChoices(d.allDay);
    const alertSel = (i) => { const cur = d.alerts[i]; const known = cur === undefined || choices.some(([o]) => Math.abs(o - cur) < 1);
      return `<label class="frow"><span class="lbl">${i ? "Second alert" : "Alert"}</span><select class="bare" data-change="ev-alert" data-i="${i}" aria-label="${i ? "Second alert" : "Alert"}" ${dis}>
        <option value="none" ${cur === undefined ? "selected" : ""}>None</option>
        ${known ? "" : `<option value="${cur}" selected>${esc(alertLabel(cur, d.allDay))}</option>`}
        ${choices.map(([o, l]) => `<option value="${o}" ${cur !== undefined && Math.abs(o - cur) < 1 ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`; };
    const custom = tag === "custom" && !d.rep.complex;
    const unit = { daily: "day", weekly: "week", monthly: "month", yearly: "year" };
    const endISO = D.key(d.rep.endDate ? new Date(d.rep.endDate * 1000) : oneMonthAfter(d.start));
    const showEnd = d.rep.freq !== "never" && !d.rep.complex;
    return `<div class="fsec"><div class="fgroup">
      <label class="frow"><span class="lbl">Repeat</span><select class="bare" data-change="ev-repeat" aria-label="Repeat" ${dis}>
        ${REPEATS.map(([k, l]) => `<option value="${k}" ${k === tag ? "selected" : ""}>${esc(k === "custom" && d.rep.complex ? "Custom (kept as set in Calendar)" : l)}</option>`).join("")}</select></label>
      ${custom ? `<label class="frow"><span class="lbl">Every</span><span class="h g8"><input class="bare" type="number" min="1" max="999" inputmode="numeric" data-change="ev-rep-n" value="${d.rep.interval}" aria-label="Repeat every" style="width:4em" ${dis}>
          <select class="bare" data-change="ev-rep-unit" aria-label="Repeat unit" ${dis}>${Object.entries(unit).map(([f, u]) => `<option value="${f}" ${f === d.rep.freq ? "selected" : ""}>${u}${d.rep.interval === 1 ? "" : "s"}</option>`).join("")}</select></span></label>` : ""}
      ${showEnd ? `<label class="frow"><span class="lbl">End repeat</span><select class="bare" data-change="ev-rep-end" aria-label="End repeat" ${dis}>
          ${[["never", "Never"], ["date", "On date"], ["count", "After a number of times"]].map(([k, l]) => `<option value="${k}" ${k === d.rep.endKind ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        ${d.rep.endKind === "date" ? `<label class="frow"><span class="lbl">End date</span><input class="bare evdt" type="date" data-change="ev-rep-date" value="${endISO}" min="${D.key(d.start)}" ${dis}></label>` : ""}
        ${d.rep.endKind === "count" ? `<label class="frow"><span class="lbl">Times</span><input class="bare" type="number" min="1" max="999" inputmode="numeric" data-change="ev-rep-count" value="${d.rep.count}" aria-label="Number of times" style="width:4em" ${dis}></label>` : ""}` : ""}
      ${alertSel(0)}${d.alerts.length ? alertSel(1) : ""}
    </div>${d.alertsComplex ? '<p class="ffoot">This event also has an alert set in Apple Calendar for a date or a place. Changing the alerts here replaces it.</p>' : ""}</div>`;
  }
  F.on("ev-kind", (el) => { if (!ev || ev.event) return; ev.d.kind = el.dataset.value; ev.api.update(); });
  F.on("ev-video-remove", () => { if (!ev) return; ev.d.url = ""; ev.api.update(); });
  F.on("ev-video-paste", async () => {
    if (!ev) return;
    let t = "";
    try { t = (await navigator.clipboard.readText()).trim(); } catch { /* not allowed: ask instead */ }
    if (!t) { const v = await F.alert({ title: "Video call link", message: "Paste a FaceTime, Zoom, Google Meet or Teams link.", input: { placeholder: "https://", value: "" },
      buttons: [{ label: "Add link", value: "ok" }, { label: "Cancel", kind: "cancel" }] }); if (!v || !ev) return; t = String(v.text || "").trim(); }
    if (!/^https?:\/\//i.test(t)) { F.toast("That isn't a link. Copy the meeting link, then try again."); return; }
    ev.d.url = t; ev.api.update();
  });
  F.onChange("ev-repeat", (el) => {
    if (!ev) return; const v = el.value, r = ev.d.rep;
    if (v === "never") ev.d.rep = { ...NEVER };
    else if (v === "custom") ev.d.rep = r.freq === "never" || r.complex ? { ...NEVER, freq: "weekly" } : { ...r, complex: false };
    else ev.d.rep = { ...NEVER, freq: v === "weekly2" ? "weekly" : v, interval: v === "weekly2" ? 2 : 1,
      ...(r.freq !== "never" && !r.complex ? { endKind: r.endKind, endDate: r.endDate, count: r.count } : {}) };   // the end stays
    ev.d.repCustom = v === "custom";      // the interval / end rows stay open while he sets them
    ev.api.update();
  });
  F.onChange("ev-rep-n", (el) => { if (!ev) return; ev.d.rep = { ...ev.d.rep, interval: Math.max(1, Math.min(999, parseInt(el.value, 10) || 1)) }; ev.api.update(); });
  F.onChange("ev-rep-unit", (el) => { if (!ev) return; ev.d.rep = { ...ev.d.rep, freq: el.value }; ev.api.update(); });
  F.onChange("ev-rep-end", (el) => { if (!ev) return; const k = el.value;
    ev.d.rep = { ...ev.d.rep, endKind: k, endDate: k === "date" ? (ev.d.rep.endDate || Math.round(endOfDay(oneMonthAfter(ev.d.start)).getTime() / 1000)) : null }; ev.api.update(); });
  F.onChange("ev-rep-date", (el) => { if (!ev || !el.value) return; ev.d.rep = { ...ev.d.rep, endDate: Math.round(new Date(el.value + "T23:59").getTime() / 1000) }; ev.api.update(); });
  F.onChange("ev-rep-count", (el) => { if (!ev) return; ev.d.rep = { ...ev.d.rep, count: Math.max(1, Math.min(999, parseInt(el.value, 10) || 1)) }; ev.api.update(); });
  F.onChange("ev-alert", (el) => {
    if (!ev) return; const i = +el.dataset.i, a = [...ev.d.alerts];
    if (el.value === "none") a.splice(i, 1); else a[i] = +el.value;
    // closest to the start first, the same order the app shows and every reopen gives (QA 12-22)
    ev.d.alerts = [...new Set(a.filter((x) => x !== undefined))].sort((x, y) => y - x); ev.d.alertsComplex = false; ev.api.update();
  });
  F.onInput("ev-field", (el) => {
    if (!ev) return;
    ev.d[el.dataset.k] = el.value;
    if (el.dataset.k === "title") {
      const b = ev.api.el.querySelector('.sheetbar [data-act="ev-save"]');
      if (b) b.disabled = !el.value.trim();
    }
  });
  F.onChange("ev-allday", (el) => {
    if (!ev) return; const was = ev.d.allDay; ev.d.allDay = el.checked;
    // timed and all-day alerts mean different things: switching keeps "an alert", at the other kind's default
    if (was !== ev.d.allDay && ev.d.alerts.length) ev.d.alerts = ev.d.allDay ? [-54000] : [-900];
    ev.api.update();
  });
  F.onChange("ev-start", (el) => {
    if (!ev) return;
    const v = parseDT(el.value, ev.d.allDay); if (!v || isNaN(v)) return;
    const len = ev.d.end - ev.d.start;
    if (ev.d.allDay) v.setHours(ev.d.start.getHours(), ev.d.start.getMinutes());
    ev.d.start = v;
    if (len > 0) ev.d.end = new Date(v.getTime() + len);
    ev.api.update();
  });
  F.onChange("ev-end", (el) => {
    if (!ev) return;
    const v = parseDT(el.value, ev.d.allDay); if (!v || isNaN(v)) return;
    if (ev.d.allDay) v.setHours(ev.d.end.getHours(), ev.d.end.getMinutes());
    ev.d.end = v < ev.d.start ? new Date(ev.d.start) : v;
    ev.api.update();
  });
  F.onChange("ev-cal", (el) => { if (!ev) return; ev.d.calendar = el.value; ev.api.update(); });

  F.on("ev-save", async () => {
    if (!ev || !ev.d.title.trim()) return;
    if (ev.d.recurring && ev.event) {
      // a changed Repeat or End repeat changes the series from here on: no "this event only" (QA 12-22, as the app)
      const repChanged = !sameRep(ev.d.rep, ev.rep0);
      const v = await F.alert({ title: "This is a repeating event", buttons: [...(repChanged ? [] : [{ label: "Save for this event only", value: "one" }]), { label: "Save for all future events", value: "all" }, { label: "Cancel", kind: "cancel" }] });
      if (!v) return;
      return save(v === "all");
    }
    return save(false);
  });
  async function save(allFuture) {
    const s = ev; if (!s) return;
    const d = { ...s.d, title: s.d.title.trim() };
    let start = d.start, end = d.end < d.start ? d.start : d.end;
    if (d.allDay) { start = D.start(start); end = new Date(D.start(end).getTime() + 86399000); }
    const sec = (x) => Math.round(x.getTime() / 1000);
    const when = d.allDay ? start.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })
      : start.toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const rem = !s.event && d.kind === "reminder";
    const toastText = (s.event ? "Saved " : rem ? "Added reminder " : "Added ") + `“${d.title}”, ${when}`;
    const url = (d.url || "").trim();
    s.busy = true; s.api.update();
    try {
      if (s.event) {
        // base = the event as this sheet showed it: the iPhone refuses the change if another device changed it since (QA 12-20)
        // repeat/alerts/url go only when he changed them (an older iPhone build, or a rule this form can't show, is left alone)
        const b = d.base || {}, extra = {};
        if (url !== (b.url || "")) extra.url = url;
        if (!sameAlerts(d.alerts, b.alerts) || (d.alertsComplex === false && s.event.alertsComplex)) extra.alerts = d.alerts;
        if (!sameRep(d.rep, b.rep || (s.event.repeats ? { ...NEVER, freq: "daily", complex: true } : NEVER))) extra.repeat = d.rep;
        if (b.known) Object.assign(extra, { baseUrl: b.url || "", baseAlerts: b.alerts || [], ...(b.rep ? { baseRepeat: b.rep } : {}) });
        await F.cmd("update_event", { itemID: s.event.itemID, occurrenceStart: sec(s.event.start), allFuture: !!allFuture || "repeat" in extra, title: d.title, start: sec(start), end: sec(end),
          allDay: d.allDay, location: d.location, notes: d.notes, calendar: d.calendar,
          baseTitle: s.event.title, baseStart: sec(s.event.start), baseEnd: sec(s.event.end), ...extra }, toastText.replace(/^Saved /, "Saving ") + (s.event ? ". Waiting for your iPhone…" : ""));
      } else {
        await F.cmd("add_event", rem
          ? { kindOf: "reminder", title: d.title, start: sec(start), end: sec(start), allDay: d.allDay, notes: d.notes || undefined }
          : { title: d.title, start: sec(start), end: sec(end), allDay: d.allDay, location: d.location, notes: d.notes || undefined, calendar: d.calendar || undefined,
              url: url || undefined, alerts: d.alerts, repeat: d.rep.freq === "never" ? undefined : d.rep }, toastText);
      }
      s.opts.onSaved?.();
      s.api.close();
    } catch (e) {
      s.busy = false; if (s.api.el.open) s.api.update();
      F.toast("Couldn't save the event: " + F.friendly(e.message));
    }
  }
  F.on("ev-delete", async () => {
    const s = ev; if (!s?.event) return;
    const buttons = s.d.recurring
      ? [{ label: "Delete this event only", kind: "destructive", value: "one" }, { label: "Delete all future events", kind: "destructive", value: "all" }, { label: "Cancel", kind: "cancel" }]
      : [{ label: "Delete event", kind: "destructive", value: "one" }, { label: "Cancel", kind: "cancel" }];
    const v = await F.alert({ title: `Delete "${s.d.title}"?`, message: "It's removed from Apple Calendar on all your devices.", buttons });
    if (!v) return;
    const allFuture = v === "all";
    await F.cmd("delete_event", { itemID: s.event.itemID, occurrenceStart: Math.round(s.event.start.getTime() / 1000), allFuture },
      `Deleted “${s.d.title}”` + (allFuture ? " and its future repeats" : ""));
    s.api.close();
  });

  F.openEventEdit = openEventEdit;
  F.openCalendarFilter = openCalendarFilter;

  // ------------------------------------------------------------ CalendarTab: Agenda · Day · Week (Design System v2 §10)
  let anchor = null;   // Agenda: first day shown; null = today
  let span = 30;
  let cursor = null;   // Day / Week: the day shown (Week: a day inside the range); null = today
  const VIEWS = [["month", "Month"], ["day", "Day"], ["week", "Week"], ["agenda", "Agenda"]];
  // Month (2026-12-05, the app's CalendarMonth) is the first view: shown once on every browser, then his choice is kept
  let calView = (() => {
    try {
      if (!localStorage.getItem("friday.calMonthIntroduced")) { localStorage.setItem("friday.calMonthIntroduced", "1"); localStorage.setItem("friday.calView", "month"); }
      const v = localStorage.getItem("friday.calView"); return VIEWS.some(([k]) => k === v) ? v : "month";
    } catch { return "month"; }
  })();
  const setView = (v) => { calView = v; try { localStorage.setItem("friday.calView", v); } catch {} };
  const wideWeek = () => matchMedia("(min-width: 900px)").matches;   // 7 days on the sidebar layout, 3 below
  const hourPx = () => (matchMedia("(max-width: 639px)").matches ? 56 : 64);
  let tg = { key: "", scroll: null };   // remembers the grid's scroll for re-renders of the same range

  function dayBlock(day, events, now, isToday) {
    const allDay = events.filter((e) => e.allDay), timed = events.filter((e) => !e.allDay);
    const dk = D.key(day);
    return `<section class="card p16 v g12 calday">
      <div class="lockup">
        <span class="calday-name"><span class="t15 w6 ink">${isToday ? "Today" : esc(D.wd(day))}</span><span class="t-meta">${esc(D.md(day))}</span>${isToday ? ui.tag("Now " + D.time(now), "now") : ""}</span>
        <span class="lk-trail">${ui.btn({ icon: "plus", kind: "icon", cls: "small filled", act: "cal-add", data: { day: dk }, aria: "Add event on " + D.md(day) })}</span>
      </div>
      ${allDayChips(allDay)}
      ${timed.map((e) => eventRow(e, now, isToday)).join("")}
      ${events.length ? "" : `<div class="h g8 freeday"><span class="t15 w5 ink2 grow">Free day</span>${ui.btn({ label: "Add", icon: "plus", kind: "small", act: "cal-add", data: { day: dk }, aria: "Add an event on " + day.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) })}</div>`}
    </section>`;
  }

  // ---- the time grid
  const bigRockIndex = () => {
    const p = F.planner(); const out = [];
    if (!p) return out;
    for (const w of Object.values(p.weeks || {})) for (const r of w?.rocks || []) {
      const role = (p.roles || []).find((x) => x.id === r.roleID)?.name || "";
      out.push({ title: String(r.title || "").trim().toLowerCase(), role });
    }
    return out;
  };
  function bigRockFor(e, rocks) {
    const t = String(e.title || "").trim();
    const m = /^big rock\s*[:·-]\s*(.+)$/i.exec(t);
    const key = (m ? m[1] : t).trim().toLowerCase();
    const r = rocks.find((x) => x.title && x.title === key);
    if (r) return r;
    return m ? { title: key, role: "" } : null;
  }
  /** Overlapping events split into columns: each cluster of overlaps shares its width. */
  function layoutDay(evs) {
    const items = evs.map((e) => ({ e, s: +e._s, f: +e._f })).sort((a, b) => a.s - b.s || b.f - a.f);
    let cluster = [], cols = [], end = -Infinity;
    const flush = () => { for (const it of cluster) it.n = cols.length; cluster = []; cols = []; };
    for (const it of items) {
      if (it.s >= end) { flush(); end = -Infinity; }
      let c = cols.findIndex((f) => f <= it.s);
      if (c < 0) { c = cols.length; cols.push(it.f); } else cols[c] = it.f;
      it.c = c; cluster.push(it); end = Math.max(end, it.f);
    }
    flush();
    return items;
  }
  const hhLabel = (h) => (h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`);
  function gridRange(now) {
    const c = D.start(cursor || now);
    if (calView === "day") return { start: c, n: 1 };
    if (wideWeek()) return { start: D.weekStart(c), n: 7 };
    return { start: c, n: 3 };
  }
  function rangeTitle(start, n) {
    // CalendarGrid.rangeTitle: "Today, Nov 20" / "Thu, Nov 20"
    if (n === 1) return esc(D.same(start, new Date()) ? "Today, " + D.md(start) : D.short(start));
    const end = D.add(start, n - 1);
    const sameMonth = start.getMonth() === end.getMonth();
    return esc(`${D.md(start)} – ${sameMonth ? end.getDate() : D.md(end)}`);
  }
  function timeGrid(now) {
    const { start, n } = gridRange(now);
    const H = hourPx(), all = F.events(), rocks = bigRockIndex();
    const days = Array.from({ length: n }, (_, i) => D.add(start, i));
    const cols = `64px repeat(${n}, minmax(0, 1fr))`;
    const head = days.map((d) => { const today = D.same(d, now);
      return `<button type="button" class="tg-dh ${today ? "today" : ""}" data-act="cal-pickday" data-day="${D.key(d)}" ${n === 1 ? "disabled" : ""} aria-label="${esc(D.wide(d) + (n > 1 ? ". Show this day" : ""))}">
        <span class="tg-wd">${esc(D.wdShort(d))}</span><span class="tg-dn">${d.getDate()}</span></button>`; }).join("");
    const allDay = days.map((d) => {
      const evs = eventsOn(d, all).filter((e) => e.allDay);
      const cap = n > 1 ? 2 : 6, over = evs.length > cap;
      return `<div class="tg-ad">${evs.slice(0, over ? cap - 1 : cap).map((e) => { const col = evColor(e); return `<button type="button" class="plain press tg-chip evtint" data-act="cal-open-event" data-id="${esc(e.id)}" style="--evc:${hexRGBA(col, 1)};--evt:${hexRGBA(col, 0.18)}" title="${esc(e.title)}"><span class="ell">${esc(e.title)}</span></button>`; }).join("")}${over ? `<button type="button" class="plain tg-more" data-act="cal-pickday" data-day="${D.key(d)}">+${evs.length - cap + 1} more</button>` : ""}</div>`;
    }).join("");
    const hasAllDay = days.some((d) => eventsOn(d, all).some((e) => e.allDay));   // no empty "All day" strip eating the hours
    const lines = Array.from({ length: 24 }, (_, h) => `<i class="tg-hr" style="top:${h * H}px"></i><i class="tg-half" style="top:${h * H + H / 2}px"></i>`).join("");
    const nowY = days.some((d) => D.same(d, now)) ? (now - D.start(now)) / 3600000 * H : null;
    const labels = Array.from({ length: 23 }, (_, k) => (nowY != null && Math.abs((k + 1) * H - nowY) < 14 ? "" : `<span class="tg-hl" style="top:${(k + 1) * H}px">${hhLabel(k + 1)}</span>`)).join("");
    let nowGutter = "";
    const columns = days.map((d, di) => {
      const a = D.start(d), b = D.add(a, 1), today = D.same(d, now);
      const evs = eventsOn(d, all).filter((e) => !e.allDay).map((e) => ({ ...e, _s: e.start < a ? a : e.start, _f: e.end > b ? b : e.end }));
      const blocks = layoutDay(evs).map((it) => {
        const e = it.e, top = (it.e._s - a) / 3600000 * H, h = Math.max(20, (it.e._f - it.e._s) / 3600000 * H - 2);
        const col = evColor(e), past = e.end < now, rock = bigRockFor(e, rocks), rc = rock && rock.role ? F.roleColor(rock.role) : null;
        const bar = rc ? rc.fill : col;
        const w = 100 / it.n, left = it.c * w;
        const time = `${D.time(e.start)} – ${D.time(e.end)}`;
        // the title gets the room first: the time line shows only when the title still has two lines above it
        const fit = Math.max(1, Math.floor((h - 8) / 17)), showTm = h >= 36, tLines = Math.max(1, fit - 1), tight = showTm && fit < 3;
        // drag to move / bottom edge to resize: only a whole-day-inside, writable, already-saved event (same as the app)
        const cal = F.calendars().find((c) => c.title === e.calendar || c.id === e.calendarID);
        const canDrag = !e.pending && cal?.writable !== false && e.start >= a && e.end <= b;
        const dragAttrs = canDrag ? `data-drag="1" data-item="${esc(e.itemID)}" data-s="${Math.round(e.start / 1000)}" data-e="${Math.round(e.end / 1000)}" data-di="${di}" data-rec="${e.repeats ? 1 : 0}" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+Shift+ArrowUp Alt+Shift+ArrowDown"` : "";
        return `<button type="button" class="tg-ev ${past ? "past" : ""} ${h < 36 ? "short" : ""} ${tight ? "tight" : ""} ${e.pending ? "pending" : ""} ${canDrag ? "dr" : ""}" data-act="cal-open-event" data-id="${esc(e.id)}" ${dragAttrs}
          style="top:${top}px;height:${h}px;left:calc(${left}% + 2px);width:calc(${w}% - 4px);--evc:${hexRGBA(bar, past ? 0.6 : 1)};--evt:${hexRGBA(col, past ? 0.09 : 0.18)}"
          aria-label="${esc(`${e.title}, ${time}${rock ? ", Big Rock" : ""}${e.pending ? ", waiting for your iPhone to save it" : ""}${canDrag ? ". Drag to move; Alt and arrow keys move it 15 minutes, add Shift to change its length" : ""}`)}">${canDrag && h >= 28 ? '<i class="tg-grip" aria-hidden="true"></i>' : ""}
          <span class="tg-et">${rock ? F.icon("mountain.2", 'class="tg-rock"') : ""}<span class="${h < 36 ? "ell" : "tg-tt"}" style="--lines:${tLines};--lines-n:${fit}">${esc(e.title)}</span></span>${showTm ? `<span class="tg-tm">${esc(D.time(e.start))}<span class="tg-end"> – ${esc(D.time(e.end))}</span></span>` : ""}</button>`;
      }).join("");
      let nowLine = "";
      if (today) {
        const y = (now - a) / 3600000 * H;
        nowLine = `<i class="tg-now" style="top:${y}px" aria-hidden="true"></i>`;
        nowGutter = `<span class="tg-nowl" style="top:${y}px">${esc(D.time(now))}</span>`;
      }
      return `<div class="tg-col ${today ? "today" : ""}" style="grid-column:${di + 2}" data-day="${D.key(d)}" role="group" aria-label="${esc(D.wide(d))}. Tap an empty time to add an event">${blocks}${nowLine}</div>`;
    }).join("");
    return { html: `<section class="card tg" style="--hour:${H}px;--tg-cols:${cols}" data-key="${calView}:${D.key(start)}:${n}">
      <div class="tg-head"><span class="tg-gut"></span>${head}</div>
      ${hasAllDay ? `<div class="tg-allrow"><span class="tg-gut tg-adl">All day</span>${allDay}</div>` : ""}
      <div class="tg-scroll"><div class="tg-body" style="height:${24 * H}px">
        <div class="tg-gutter">${labels}${nowGutter}</div>
        <div class="tg-lines">${lines}</div>
        ${columns}
      </div></div>
    </section>`, title: rangeTitle(start, n), start, n };
  }

  // ---- Month (CalendarMonth in CalendarMonthViews.swift): the month on a card, the chosen day's card beside or under it.
  // Only the LAYOUT came from What Do You Want?; every part is Friday's own (card, 12-radius day, today in the blue circle
  // the Week header uses, dots in each event's own calendar colour, the Agenda's day card).
  const monthOf = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
  const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
  const monthTitle = (d) => d.toLocaleDateString([], { month: "long", year: "numeric" });
  function monthGrid(now) {
    const sel = D.start(cursor || now), first = monthOf(sel);
    const lead = first.getDay();   // the app follows the phone's first weekday; the web shows Sunday first, as the app does in the US
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const all = F.events();
    const wd = ["S", "M", "T", "W", "T", "F", "S"].map((x) => `<span class="mg-wd" aria-hidden="true">${x}</span>`).join("");
    let cells = "";
    for (let i = 0; i < lead; i++) cells += '<span class="mg-pad" aria-hidden="true"></span>';
    for (let n = 1; n <= count; n++) {
      const d = new Date(first.getFullYear(), first.getMonth(), n);
      const evs = eventsOn(d, all), today = D.same(d, now), picked = D.same(d, sel);
      const dots = evs.slice(0, 3).map((e) => `<i style="background:${esc(evColor(e))}"></i>`).join("");
      const spoken = (today ? "Today, " : "") + d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) + ", " + (evs.length ? (evs.length === 1 ? "1 event" : `${evs.length} events`) : "free");
      cells += `<button type="button" class="mg-day ${today ? "today" : ""} ${picked ? "sel" : ""}" data-act="cal-selday" data-day="${D.key(d)}" aria-pressed="${picked}" aria-label="${esc(spoken)}">
        <span class="mg-n">${n}</span><span class="mg-dots">${dots}</span></button>`;
    }
    for (let i = (lead + count) % 7; i && i < 7; i++) cells += '<span class="mg-pad" aria-hidden="true"></span>';
    const weeks = Math.ceil((lead + count) / 7);
    return `<div class="calmonth" style="--weeks:${weeks}">
      <section class="card mg" role="group" aria-label="${esc(monthTitle(first))}">${wd}${cells}</section>
      ${dayBlock(sel, eventsOn(sel, all), now, D.same(sel, now))}
    </div>`;
  }

  function toolbar(now, title) {
    // a phone-width window has room for 3 days side by side, so that view says "3 Days" there, not "Week"
    const seg = ui.seg("cal-view", VIEWS.map(([k, l]) => [k, k === "week" && !wideWeek() ? "3 Days" : l]), calView).replace('class="seg"', 'class="seg fit calseg" aria-label="Calendar view"');
    if (calView === "month") {
      const sel = D.start(cursor || now);
      return `<div class="caltool">${seg}
      <div class="stepper-d">${ui.btn({ icon: "chevron.left", kind: "icon", cls: "small filled", act: "cal-step", data: { dir: -1 }, aria: "Previous month" })}
        <span class="sd-t t15 w6 ink">${esc(monthTitle(sel))}</span>
        ${ui.btn({ icon: "chevron.right", kind: "icon", cls: "small filled", act: "cal-step", data: { dir: 1 }, aria: "Next month" })}</div>
      ${ui.btn({ label: "Today", kind: "small", act: "cal-today", disabled: !cursor || D.same(cursor, now) })}</div>`;
    }
    if (calView === "agenda") {
      return `<div class="caltool">${seg}
        <div class="actbar caltool-r">${ui.btn({ label: "Earlier", icon: "chevron.up", kind: "small", act: "cal-earlier" })}${ui.btn({ label: "Go to date", icon: "calendar", kind: "small", act: "cal-goto" })}${anchor ? ui.btn({ label: "Today", kind: "small", act: "cal-today" }) : ""}</div></div>`;
    }
    const isNow = (() => { const r = gridRange(now); return now >= r.start && now < D.add(r.start, r.n); })();
    return `<div class="caltool">${seg}
      <div class="stepper-d">${ui.btn({ icon: "chevron.left", kind: "icon", cls: "small filled", act: "cal-step", data: { dir: -1 }, aria: calView === "day" ? "Previous day" : "Previous days" })}
        <span class="sd-t t15 w6 ink">${title}</span>
        ${ui.btn({ icon: "chevron.right", kind: "icon", cls: "small filled", act: "cal-step", data: { dir: 1 }, aria: calView === "day" ? "Next day" : "Next days" })}</div>
      ${ui.btn({ label: "Today", kind: "small", act: "cal-today", disabled: isNow })}</div>`;
  }

  F.view("calendar", {
    render() {
      const now = new Date();
      const actions = filterButton() + ui.btn({ label: "Event", icon: "plus", kind: "primary", act: "cal-new" });
      // phones: the same two buttons as icons beside the title, so the hours get the room (D10 on the web); CSS picks one set
      const tools = `<span class="ph-tools">${filterButton()}${ui.btn({ kind: "icon", icon: "plus", cls: "primary-ic", act: "cal-new", aria: "New event", title: "New event" })}</span>`;
      const banners = (calendarAccess() ? "" : accessOffRow("Calendar")) + failedCard(EVENT_KINDS);
      if (calView === "agenda") {
        const start = anchor ? D.start(anchor) : D.start(now);
        const all = F.events();
        const eyebrow = ui.label2((anchor || now).toLocaleDateString([], { month: "long", year: "numeric" }));
        let days = "";
        for (let i = 0; i < span; i++) { const day = D.add(start, i); days += dayBlock(day, eventsOn(day, all), now, D.same(day, now)); }
        return `<div class="phc">${ui.header({ eyebrow, title: "Calendar", actions, tools })}</div>${banners}
          <div class="v cgap">${toolbar(now)}<div class="caldays">${days}</div>
          ${ui.actbar([ui.btn({ label: "Show 30 more days", icon: "chevron.down", act: "cal-more" })])}</div>`;
      }
      if (calView === "month") {
        const eyebrow = ui.label2(monthTitle(D.start(cursor || now)));
        return `<div class="phc">${ui.header({ eyebrow, title: "Calendar", actions, tools })}</div>${banners}<div class="v cgap">${toolbar(now)}${monthGrid(now)}</div>`;
      }
      const g = timeGrid(now);
      const eyebrow = ui.label2(g.start.toLocaleDateString([], { month: "long", year: "numeric" }));
      return `<div class="phc">${ui.header({ eyebrow, title: "Calendar", actions, tools })}</div>${banners}<div class="v cgap">${toolbar(now, g.title)}${g.html}</div>`;
    },
    after(root) {
      const grid = root.querySelector(".tg"); if (!grid) { tg.key = ""; return; }
      const sc = grid.querySelector(".tg-scroll"), screen = root;
      // the grid fills the rest of the window; the hours scroll inside it
      const absTop = (el) => { let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
      const avail = screen.clientHeight - (absTop(sc) - absTop(screen)) - 24;
      sc.style.height = Math.max(360, Math.min(24 * hourPx(), avail)) + "px";
      const sb = sc.offsetWidth - sc.clientWidth;   // keep the day headers over their columns when a scrollbar shows
      for (const r of grid.querySelectorAll(".tg-head, .tg-allrow")) r.style.paddingRight = sb + "px";
      const key = grid.dataset.key;
      if (key === tg.key && tg.scroll != null) sc.scrollTop = tg.scroll;
      else {
        const now = new Date(), H = hourPx();
        const showsToday = !!grid.querySelector(".tg-col.today");
        const hour = showsToday ? Math.max(0, now.getHours() + now.getMinutes() / 60 - 1) : 8;
        sc.scrollTop = Math.max(0, hour * H - 12);
      }
      tg.key = key; tg.scroll = sc.scrollTop;
      sc.addEventListener("scroll", () => { tg.scroll = sc.scrollTop; }, { passive: true });
    },
  });

  F.on("cal-view", (el) => { setView(el.dataset.value); tg.key = ""; F.render(); });
  /** Month ‹ ›: lands on today when today is in that month, else on the 1st (as the app does). */
  function stepMonth(dir) {
    const now = new Date(), m = addMonths(D.start(cursor || now), dir);
    cursor = (m.getFullYear() === now.getFullYear() && m.getMonth() === now.getMonth()) ? null : m;
    F.render();
  }
  F.on("cal-selday", (el) => { cursor = D.parse(el.dataset.day); if (D.same(cursor, new Date())) cursor = null; F.render(); });
  F.on("cal-step", (el) => {
    if (calView === "month") return stepMonth(+el.dataset.dir);
    const dir = +el.dataset.dir, now = new Date(), { n } = gridRange(now);
    cursor = D.add(D.start(cursor || now), dir * n);
    if (D.same(cursor, now)) cursor = null;
    F.render();
  });
  F.on("cal-pickday", (el) => { cursor = D.parse(el.dataset.day); if (D.same(cursor, new Date())) cursor = null; setView("day"); F.render(); });
  // ------------------------------------------------------------ drag an event (Day / 3 Days / Week), same rules as the app
  // Mouse: click-drag. Touch: hold, then drag (a plain swipe still scrolls). Bottom edge = change the end time.
  // 15-minute snap, live time label, saved to the real calendar through the iPhone, Undo in the toast. A repeating
  // event changes this occurrence only; a Big Rock block stays in its own week.
  const SNAP = 15;
  const DRG = { st: null, block: false };
  const evAt = (el) => ({ item: el.dataset.item, s: +el.dataset.s, e: +el.dataset.e, di: +el.dataset.di, rec: el.dataset.rec === "1",
    title: findEvent(el.dataset.id)?.title || "" });
  async function commitMove(el, ns, ne) {
    const ev = evAt(el);
    if (ns === ev.s && ne === ev.e) return;
    const wk = (x) => D.weekStart(new Date(x * 1000)).getTime();
    if (/^big rock\s*[:·]/i.test(ev.title) && wk(ns) !== wk(ev.s)) { F.toast("A Big Rock block stays in its own week. Move it within this week."); F.render(); return; }
    const t = (x) => D.time(new Date(x * 1000)), sameDay = D.same(new Date(ns * 1000), new Date(ev.s * 1000));
    // only queued until the iPhone carries it out: said as "Moving…", then confirmed (or refused) when it has (QA 12-20)
    const where = ns !== ev.s ? `to ${sameDay ? "" : D.wdShort(new Date(ns * 1000)) + " "}${t(ns)}` : `to end at ${t(ne)}`;
    const text = `${ns !== ev.s ? "Moving" : "Changing"} “${ev.title}” ${where}${ev.rec ? " (this one only)" : ""}. Waiting for your iPhone…`;
    const c = await F.cmd("update_event", { itemID: ev.item, occurrenceStart: ev.s, allFuture: false, title: ev.title, start: ns, end: ne, baseTitle: ev.title, baseStart: ev.s, baseEnd: ev.e });
    watchApplied(c.id, ns !== ev.s ? `Moved “${ev.title}” ${where}.` : `“${ev.title}” now ends ${t(ne)}.`, ev.title);
    F.render();   // the queued change is already applied by F.events(): drawn at the new time at once (QA #12)
    F.toast(text, { undo: () => {
      // the event's editor is open: it still shows the dropped time, and Save would move it again. Close it (QA 12-19)
      const open = F.calendarOpenSheet?.();
      const oe = open?.event;
      if (oe && (oe.itemID === ev.item || (oe.title === ev.title && Math.abs(oe.start / 1000 - ns) < 60))) open.api.close();
      return F.cmd("update_event", { itemID: ev.item, occurrenceStart: ns, allFuture: false, title: ev.title, start: ev.s, end: ev.e, baseTitle: ev.title, baseStart: ns, baseEnd: ne });
    } });
  }
  /** A queued change: once the iPhone has run it, say so (done, or why not). */
  const watching = new Map();
  function watchApplied(id, doneText, title) { watching.set(id, { doneText, title, at: Date.now() }); }
  F.onRender(() => {
    if (!watching.size) return;
    const done = new Set(F.snap()?.applied || []), f = failedMap();
    for (const [id, w] of watching) {
      if (f[id]) { watching.delete(id); F.toast(`Your iPhone couldn't change “${w.title}”: ${f[id]}`); }
      else if (done.has(id)) { watching.delete(id); F.toast(w.doneText); }
      else if (Date.now() - w.at > 30 * 60000) watching.delete(id);
    }
  });
  function dragBegin(st) {
    st.on = true; st.el.classList.add("dragging", st.mode === "move" ? "moving" : "resizing");
    document.body.classList.add(st.mode === "move" ? "ev-grabbing" : "ev-resizing");
    // moving: the original stays, faded; a dashed ghost shows where it will land (same look as the app)
    if (st.mode === "move") {
      st.ghost = document.createElement("div"); st.ghost.className = "tg-ghost"; st.ghost.setAttribute("aria-hidden", "true");
      st.ghost.style.cssText = `top:${st.el.style.top};height:${st.el.style.height};left:${st.el.style.left};width:${st.el.style.width}`;
      st.ghost.innerHTML = `<span class="tg-gt">${esc(st.ev.title)}</span>`;
      st.el.parentElement.appendChild(st.ghost);
    }
    st.label = document.createElement("span"); st.label.className = "tg-dlabel"; st.label.setAttribute("aria-hidden", "true");
    // near a side of the grid, the label sits against that side instead of hanging out of the card
    const r = st.el.getBoundingClientRect(), g = st.el.closest(".tg-body").getBoundingClientRect();
    if (r.right > g.right - 60) st.label.classList.add("end"); else if (r.left < g.left + 110) st.label.classList.add("start");
    (st.ghost || st.el).appendChild(st.label); dragPaint(st, 0, 0);
    navigator.vibrate?.(8);
  }
  function dragPaint(st, dx, dy) {
    const { el, ev, H, colW, n } = st, len = ev.e - ev.s, min0 = Math.round((ev.s - st.day0) / 60);
    let dm = Math.round(dy / (H / 60) / SNAP) * SNAP, dd = 0;
    if (st.mode === "move") {
      dm = Math.min(Math.max(dm, -min0), 24 * 60 - len / 60 - min0);
      dd = colW ? Math.min(Math.max(Math.round(dx / colW), -ev.di), n - 1 - ev.di) : 0;
      st.ns = ev.s + dm * 60 + dd * 86400; st.ne = st.ns + len;
      (st.ghost || el).style.transform = `translate(${dd * colW}px, ${dm * H / 60}px)`;
    } else {
      st.ns = ev.s; st.ne = Math.min(Math.max(ev.e + dm * 60, ev.s + SNAP * 60), st.day0 + 86400);
      el.style.height = Math.max(20, (st.ne - ev.s) / 3600 * H - 2) + "px";
    }
    st.label.textContent = `${D.time(new Date(st.ns * 1000))} – ${D.time(new Date(st.ne * 1000))}`;
  }
  function dragEnd(commit) {
    const st = DRG.st; DRG.st = null; if (!st) return;
    clearTimeout(st.timer);
    document.body.classList.remove("ev-grabbing", "ev-resizing");
    st.ghost?.remove();
    if (!st.on) return;
    DRG.block = true; setTimeout(() => { DRG.block = false; }, 350);   // the click that ends a drag doesn't open the event
    if (commit && (st.ns !== st.ev.s || st.ne !== st.ev.e)) commitMove(st.el, st.ns, st.ne).catch((e) => F.toast(F.friendly(e.message)));
    else {
      F.render();
      // held or dragged and let go on the same time: that was a tap → open the event (QA 12-19 #5)
      if (commit) { const e = findEvent(st.el.dataset.id, st.el); if (e) openEventEdit(e); }
    }
  }
  // where the press began: a click that started on ANY event is never "a click on empty grid" (QA 12-19)
  document.addEventListener("pointerdown", (e) => { DRG.downOnEvent = !!e.target.closest?.(".tg-ev, #toast"); }, true);
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.(".tg-ev.dr"); if (!el || e.button !== 0) return;
    const col = el.closest(".tg-col"), body = el.closest(".tg-body"); if (!col || !body) return;
    const r = el.getBoundingClientRect(), cr = col.getBoundingClientRect();
    const day0 = Math.round(D.parse(col.dataset.day).getTime() / 1000);
    const st = { el, ev: evAt(el), x: e.clientX, y: e.clientY, H: cr.height / 24, colW: cr.width, n: body.querySelectorAll(".tg-col").length,
      day0, mode: e.clientY > r.bottom - 10 || e.target.closest(".tg-grip") ? "resize" : "move", touch: e.pointerType !== "mouse", on: false, id: e.pointerId };
    DRG.st = st;
    if (st.touch) st.timer = setTimeout(() => { if (DRG.st === st) { dragBegin(st); try { el.setPointerCapture(st.id); } catch {} } }, 350);
  });
  document.addEventListener("pointermove", (e) => {
    const st = DRG.st; if (!st || e.pointerId !== st.id) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.on) {
      if (st.touch) { if (Math.hypot(dx, dy) > 8) { clearTimeout(st.timer); DRG.st = null; } return; }   // moved before the hold: a scroll
      if (Math.hypot(dx, dy) < 6) return;          // a click with a little mouse jitter stays a click (QA #12)
      dragBegin(st); try { st.el.setPointerCapture(st.id); } catch {}
    }
    e.preventDefault(); dragPaint(st, dx, dy);
  });
  // a held touch must not scroll the day while it drags
  document.addEventListener("touchmove", (e) => { if (DRG.st?.on) e.preventDefault(); }, { passive: false });
  document.addEventListener("pointerup", (e) => { if (DRG.st && e.pointerId === DRG.st.id) dragEnd(true); });
  document.addEventListener("pointercancel", () => dragEnd(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && DRG.st?.on) { e.preventDefault(); dragEnd(false); } });
  // the click that ends a drag is not a click: not on the event (no editor) and not on the grid (no New event)
  document.addEventListener("click", (e) => { if (DRG.block && e.target.closest?.(".tg-ev, .tg-col, .tg-body")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener("contextmenu", (e) => { if (DRG.st?.on) e.preventDefault(); });
  // keyboard: Alt+↑/↓ moves 15 minutes, Alt+Shift+↑/↓ changes the length (the VoiceOver actions in the app)
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest?.(".tg-ev.dr"); if (!el || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault(); e.stopPropagation();
    const ev = evAt(el), d = (e.key === "ArrowDown" ? 1 : -1) * SNAP * 60, day0 = Math.round(D.start(new Date(ev.s * 1000)).getTime() / 1000);
    if (e.shiftKey) { const ne = Math.min(Math.max(ev.e + d, ev.s + SNAP * 60), day0 + 86400); commitMove(el, ev.s, ne); }
    else { const ns = Math.min(Math.max(ev.s + d, day0), day0 + 86400 - (ev.e - ev.s)); commitMove(el, ns, ns + (ev.e - ev.s)); }
  }, true);

  // tap an empty slot → New event at that time (30-minute snap)
  document.addEventListener("click", (e) => {
    const col = e.target.closest?.(".tg-col"); if (!col || e.target.closest(".tg-ev") || DRG.downOnEvent) return;
    const r = col.getBoundingClientRect(), H = r.height / 24;   // works under the text-size zoom too
    const mins = Math.max(0, Math.min(23.5 * 60, Math.floor(((e.clientY - r.top) / H) * 2) * 30));
    const d = D.parse(col.dataset.day);
    openEventEdit(null, { day: d, start: new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(mins / 60), mins % 60) });
  });
  // ←/→ step the Day / Week view (not while typing or with a sheet open)
  document.addEventListener("keydown", (e) => {
    if (F.S.tab !== "calendar" || calView === "agenda" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (document.querySelector("dialog[open]") || e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    if (calView === "month") return stepMonth(e.key === "ArrowLeft" ? -1 : 1);
    const { n } = gridRange(new Date());
    cursor = D.add(D.start(cursor || new Date()), (e.key === "ArrowLeft" ? -1 : 1) * n);
    if (D.same(cursor, new Date())) cursor = null;
    F.render();
  });
  // 7 ⇄ 3 days when the window crosses 900 px
  let wasWide = wideWeek();
  addEventListener("resize", () => { const w = wideWeek(); if (w !== wasWide && F.S.tab === "calendar") { wasWide = w; tg.key = ""; F.render(); } });

  F.on("cal-new", () => openEventEdit(null, { day: cursor || new Date() }));
  F.on("cal-add", (el) => { const day = D.parse(el.dataset.day); openEventEdit(null, { day: D.same(day, new Date()) ? new Date() : day }); });
  F.on("cal-earlier", () => { anchor = D.add(anchor ? D.start(anchor) : D.start(new Date()), -7); F.render(); });
  F.on("cal-today", () => { anchor = null; cursor = null; span = 30; tg.key = ""; F.render(); });
  F.on("cal-more", () => { span += 30; F.render(); });
  // the app's "pick a day" pop-up (quick picks + a month), not the browser's date box
  F.on("cal-goto", () => F.pickDate({ title: "Go to date", confirm: "Go", value: anchor || cursor || new Date(),
    onPick: (d) => { const t = D.same(d, new Date()); anchor = t ? null : D.start(d); cursor = t ? null : D.start(d); tg.key = ""; F.render(); } }));

  // TimelineView(.periodic(by: 60)): keep "Now", NOW tags and countdowns current
  setInterval(() => {
    if (document.visibilityState !== "visible" || document.querySelector("dialog[open]")) return;
    if (F.S.tab === "calendar" || F.S.tab === "brief") F.render();
  }, 60000);
})();
