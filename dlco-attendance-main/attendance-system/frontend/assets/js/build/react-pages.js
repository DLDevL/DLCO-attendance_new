/* Generated from the .jsx files by `npm run jsx` (in backend/). Do not edit. */

// ../frontend/assets/js/pages/apply-leave.jsx
import { isoDate, parseISO, fmtShort } from "../core/html.js";
import React2, { useState, reactPage } from "../core/react.js";
import * as svc from "../data/services.js";
import { toast, confirmDialog } from "../components.js";

// ../frontend/assets/js/components-react.jsx
import React, { useEffect, useRef } from "../core/react.js";
import { initials, avatarColors } from "../core/html.js";
import { STATUS } from "../components.js";
var pascal = (name) => name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
var camelAttrs = (attrs) => Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k.replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
function Icon({ name }) {
  const node = window.lucide?.icons?.[pascal(name)];
  if (!node) return null;
  const [, attrs, shapes] = node;
  return React.createElement(
    "svg",
    { ...camelAttrs(attrs), className: `lucide lucide-${name}`, "aria-hidden": "true" },
    ...shapes.map(([tag, a]) => React.createElement(tag, camelAttrs(a)))
  );
}
function Avatar({ name, size = "", seed }) {
  const [background, color] = avatarColors(seed ?? name);
  return /* @__PURE__ */ React.createElement("span", { className: `avatar ${size}`, style: { background, color }, title: name }, initials(name));
}
function Button({ label, variant = "outline", icon, size = "", type = "button", ...rest }) {
  return /* @__PURE__ */ React.createElement("button", { type, className: `btn btn-${variant} ${size}`, ...rest }, icon && /* @__PURE__ */ React.createElement(Icon, { name: icon }), label && /* @__PURE__ */ React.createElement("span", null, label));
}
function LinkButton({ label, href, variant = "outline", icon, iconRight }) {
  return /* @__PURE__ */ React.createElement("a", { className: `btn btn-${variant}`, href }, icon && /* @__PURE__ */ React.createElement(Icon, { name: icon }), /* @__PURE__ */ React.createElement("span", null, label), iconRight && /* @__PURE__ */ React.createElement(Icon, { name: iconRight }));
}
function Card({ title, sub, actions, tone = "", children }) {
  return /* @__PURE__ */ React.createElement("section", { className: `card ${tone}` }, (title || actions) && /* @__PURE__ */ React.createElement("header", { className: "card-head" }, /* @__PURE__ */ React.createElement("div", null, title && /* @__PURE__ */ React.createElement("h2", { className: "card-title" }, title), sub && /* @__PURE__ */ React.createElement("p", { className: "card-sub" }, sub)), actions), children);
}
function PageHead({ title, sub, date, children }) {
  return /* @__PURE__ */ React.createElement("div", { className: "page-head" }, /* @__PURE__ */ React.createElement("div", null, date && /* @__PURE__ */ React.createElement("p", { className: "page-date" }, date), /* @__PURE__ */ React.createElement("h1", { className: "page-title" }, title), sub && /* @__PURE__ */ React.createElement("p", { className: "page-sub" }, sub)), children);
}
function StatCard({ label, value, suffix, note, noteIcon, noteUp = false, icon, tone = "lavender", wide = false }) {
  const body = /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "stat-label" }, /* @__PURE__ */ React.createElement("span", null, label), icon && /* @__PURE__ */ React.createElement(Icon, { name: icon })), /* @__PURE__ */ React.createElement("div", { className: "stat-value" }, value, suffix && /* @__PURE__ */ React.createElement("small", null, suffix)), note && /* @__PURE__ */ React.createElement("div", { className: `stat-note ${noteUp ? "up" : ""}` }, noteIcon && /* @__PURE__ */ React.createElement(Icon, { name: noteIcon }), /* @__PURE__ */ React.createElement("span", null, note)));
  return /* @__PURE__ */ React.createElement("article", { className: `stat stat-${tone} ${wide ? "stat-wide" : ""}` }, wide ? /* @__PURE__ */ React.createElement("div", { className: "stat-body" }, body) : body);
}
function StatusPill({ status, label }) {
  const s = STATUS[status] || STATUS.none;
  return /* @__PURE__ */ React.createElement("span", { className: `pill pill-${s.cls}` }, label || s.label);
}
function Tabs({ items, active, onSelect, tone = "" }) {
  return /* @__PURE__ */ React.createElement("div", { className: `seg ${tone}`, role: "tablist" }, items.map((it) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: it.value,
      className: `seg-btn ${it.value === active ? "active" : ""}`,
      role: "tab",
      "aria-selected": it.value === active,
      onClick: () => onSelect(it.value)
    },
    it.label
  )));
}
function EmptyState({ title, sub, icon = "inbox" }) {
  return /* @__PURE__ */ React.createElement("div", { className: "empty" }, /* @__PURE__ */ React.createElement(Icon, { name: icon }), /* @__PURE__ */ React.createElement("div", { className: "e-title" }, title), sub && /* @__PURE__ */ React.createElement("div", null, sub));
}
var SkeletonBlock = ({ h = 150 }) => /* @__PURE__ */ React.createElement("div", { className: "skel skel-block", style: { height: h } });
var SkeletonStats = () => /* @__PURE__ */ React.createElement("div", { className: "stats" }, [0, 1, 2, 3].map((i) => /* @__PURE__ */ React.createElement(SkeletonBlock, { key: i })));
var SkeletonRows = ({ n = 6 }) => /* @__PURE__ */ React.createElement("div", null, Array.from({ length: n }, (_, i) => /* @__PURE__ */ React.createElement("div", { key: i, className: "row", style: { padding: "12px 0", gap: 12 } }, /* @__PURE__ */ React.createElement("div", { className: "skel", style: { width: 28, height: 28, borderRadius: "50%" } }), /* @__PURE__ */ React.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("div", { className: "skel skel-text", style: { width: "40%" } }), /* @__PURE__ */ React.createElement("div", { className: "skel skel-text", style: { width: "22%" } })), /* @__PURE__ */ React.createElement("div", { className: "skel", style: { width: 70, height: 22, borderRadius: 99 } }))));
function ChartCanvas({ draw, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    draw(ref.current);
  }, []);
  return /* @__PURE__ */ React.createElement("canvas", { ref, role: "img", ...rest });
}

// ../frontend/assets/js/pages/apply-leave.jsx
var TYPES = ["Medical", "Personal", "Family function", "Sports / OD", "Hackathon / OD", "Other"];
function LeaveForm({ onSent }) {
  const [errs, setErrs] = useState({});
  const [toMin, setToMin] = useState(isoDate());
  const cls = (base, k) => errs[k] ? `${base} invalid` : base;
  const error = (k) => /* @__PURE__ */ React2.createElement("span", { className: "field-error" }, errs[k]);
  const onChange = (e) => {
    const { from, to } = e.currentTarget.elements;
    if (e.target.name === "from" && !to.value) to.value = e.target.value;
    setToMin(from.value || isoDate());
  };
  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    const found = {
      type: d.type ? "" : "Choose a type",
      from: d.from ? "" : "Pick a start date",
      to: !d.to ? "Pick an end date" : d.from && d.to < d.from ? "End date is before the start" : "",
      reason: d.reason.trim().length >= 5 ? "" : "Add a short reason"
    };
    setErrs(found);
    const firstBad = Object.keys(found).find((k) => found[k]);
    if (firstBad) {
      form.elements[firstBad].focus();
      return;
    }
    try {
      await svc.createLeaveRequest({ type: d.type, from: d.from, to: d.to, reason: d.reason.trim() });
      form.reset();
      toast("Request sent to your admin");
      onSent();
    } catch (err) {
      toast(err.message, { error: true });
    }
  };
  return /* @__PURE__ */ React2.createElement("form", { className: "form-grid", noValidate: true, onChange, onSubmit }, /* @__PURE__ */ React2.createElement("div", { className: "field full" }, /* @__PURE__ */ React2.createElement("label", { htmlFor: "l-type" }, "Type of leave"), /* @__PURE__ */ React2.createElement("select", { id: "l-type", className: cls("select", "type"), name: "type" }, /* @__PURE__ */ React2.createElement("option", { value: "" }, "Choose a type"), TYPES.map((t) => /* @__PURE__ */ React2.createElement("option", { key: t }, t))), error("type")), /* @__PURE__ */ React2.createElement("div", { className: "field" }, /* @__PURE__ */ React2.createElement("label", { htmlFor: "l-from" }, "From"), /* @__PURE__ */ React2.createElement("input", { id: "l-from", className: cls("input", "from"), type: "date", name: "from", min: isoDate() }), error("from")), /* @__PURE__ */ React2.createElement("div", { className: "field" }, /* @__PURE__ */ React2.createElement("label", { htmlFor: "l-to" }, "To"), /* @__PURE__ */ React2.createElement("input", { id: "l-to", className: cls("input", "to"), type: "date", name: "to", min: toMin }), error("to")), /* @__PURE__ */ React2.createElement("div", { className: "field full" }, /* @__PURE__ */ React2.createElement("label", { htmlFor: "l-reason" }, "Reason"), /* @__PURE__ */ React2.createElement("textarea", { id: "l-reason", className: cls("textarea", "reason"), name: "reason", maxLength: "500", placeholder: "A sentence or two is enough." }), error("reason")), /* @__PURE__ */ React2.createElement("div", { className: "full row", style: { justifyContent: "flex-end" } }, /* @__PURE__ */ React2.createElement(Button, { label: "Submit request", variant: "primary", icon: "send", type: "submit" })));
}
function HistoryItem({ r, onRemove }) {
  const pending = r.status === "pending";
  return /* @__PURE__ */ React2.createElement("div", { className: "leave-item", style: { padding: "12px 0" } }, /* @__PURE__ */ React2.createElement("div", { className: "leave-main", style: { minWidth: 0 } }, /* @__PURE__ */ React2.createElement("div", { className: "row", style: { justifyContent: "space-between", gap: 8 } }, /* @__PURE__ */ React2.createElement("b", null, r.type), /* @__PURE__ */ React2.createElement("span", { className: "row", style: { gap: 6, flexWrap: "nowrap" } }, /* @__PURE__ */ React2.createElement(StatusPill, { status: r.status }), /* @__PURE__ */ React2.createElement(
    "button",
    {
      className: "row-action",
      onClick: () => onRemove(r),
      "aria-label": `${pending ? "Withdraw" : "Remove"} this request`,
      title: pending ? "Withdraw request" : "Remove from history"
    },
    /* @__PURE__ */ React2.createElement(Icon, { name: pending ? "undo-2" : "trash-2" })
  ))), /* @__PURE__ */ React2.createElement("div", { className: "leave-meta" }, `${fmtShort(parseISO(r.from))}${r.to !== r.from ? ` – ${fmtShort(parseISO(r.to))}` : ""} · ${r.days} day${r.days === 1 ? "" : "s"}`), /* @__PURE__ */ React2.createElement("p", { className: "leave-reason" }, r.reason)));
}
function History({ reqs, onRemove, onClear }) {
  const decided = reqs.filter((r) => r.status !== "pending").length;
  return /* @__PURE__ */ React2.createElement(Card, { title: "Your requests", actions: decided > 0 && /* @__PURE__ */ React2.createElement(Button, { label: "Clear history", variant: "ghost", size: "btn-sm", icon: "trash-2", onClick: onClear }) }, reqs.length ? /* @__PURE__ */ React2.createElement("div", null, reqs.map((r) => /* @__PURE__ */ React2.createElement(HistoryItem, { key: r.id, r, onRemove }))) : /* @__PURE__ */ React2.createElement(EmptyState, { title: "No requests yet", sub: "Submitted requests will show up here.", icon: "inbox" }));
}
function ApplyLeave({ me: me6, reqs, reload, onRemove, onClear }) {
  return /* @__PURE__ */ React2.createElement("div", null, /* @__PURE__ */ React2.createElement(PageHead, { title: "Apply for leave", sub: "Tell your admin when and why. You’ll see the decision here." }), /* @__PURE__ */ React2.createElement("div", { className: "grid-main" }, /* @__PURE__ */ React2.createElement(Card, { title: "New request", sub: svc.isMock() ? "Demo mode — requests are saved in this browser" : "Goes straight to your admin’s Leave Requests page" }, me6 ? /* @__PURE__ */ React2.createElement(LeaveForm, { onSent: reload }) : /* @__PURE__ */ React2.createElement(
    EmptyState,
    {
      title: "Your account isn’t linked to a student record yet",
      sub: "Ask your admin to add you with the email you signed up with.",
      icon: "link-2-off"
    }
  )), /* @__PURE__ */ React2.createElement("div", null, reqs ? /* @__PURE__ */ React2.createElement(History, { reqs, onRemove, onClear }) : /* @__PURE__ */ React2.createElement(SkeletonBlock, { h: 260 }))));
}
var apply_leave_default = reactPage(async (render, ctx) => {
  const me6 = svc.me();
  let reqs = null;
  const paint = () => render(/* @__PURE__ */ React2.createElement(ApplyLeave, { me: me6, reqs, reload, onRemove: remove, onClear: clear }));
  async function loadHistory() {
    reqs = await svc.listLeaveRequests();
    if (!ctx.isStale()) paint();
  }
  const reload = () => loadHistory().catch((e) => toast(e.message, { error: true }));
  async function remove(r) {
    const pending = r.status === "pending";
    const ok = await confirmDialog({
      title: pending ? "Withdraw this request?" : "Remove this request?",
      message: pending ? "Your admin won’t see it any more." : "It will be removed from your history and your admin’s list.",
      confirmLabel: pending ? "Withdraw" : "Remove",
      danger: true
    });
    if (!ok) return;
    try {
      await svc.deleteLeaveRequest(r.id);
      toast(pending ? "Request withdrawn" : "Request removed");
      reload();
    } catch (e) {
      toast(e.message, { error: true });
    }
  }
  async function clear() {
    const ok = await confirmDialog({
      title: "Clear request history?",
      message: "All approved and rejected requests will be removed. Pending requests stay.",
      confirmLabel: "Clear history",
      danger: true
    });
    if (!ok) return;
    try {
      const n = await svc.clearLeaveHistory();
      toast(`Removed ${n} request${n === 1 ? "" : "s"}`);
      reload();
    } catch (e) {
      toast(e.message, { error: true });
    }
  }
  paint();
  await loadHistory();
  return svc.watchLeaveRequests(
    () => reqs,
    (now) => {
      reqs = now;
      if (!ctx.isStale()) paint();
    }
  );
});

// ../frontend/assets/js/pages/classes.jsx
import { html, raw, $, isoDate as isoDate2 } from "../core/html.js";
import React4, { useState as useState2, reactPage as reactPage3 } from "../core/react.js";
import * as svc3 from "../data/services.js";
import { Button as HtmlButton, openModal, confirmDialog as confirmDialog2, toast as toast2 } from "../components.js";

// ../frontend/assets/js/pages/timetable.jsx
import React3, { reactPage as reactPage2 } from "../core/react.js";
import * as svc2 from "../data/services.js";
var DAY_INDEX = { 1: "Mon", 2: "Tue", 3: "Wed", 4: "Thu", 5: "Fri", 6: "Sat" };
function tint(hex, a = 0.14) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}
function Slot({ slot, sub, now, editLabel, onEdit }) {
  const Tag = onEdit ? "button" : "div";
  const cls = `tt-slot ${slot ? "filled" : ""} ${onEdit ? "editable" : ""} ${now ? "now" : ""}`;
  const edit = onEdit ? { onClick: onEdit, "aria-label": editLabel } : {};
  if (!slot)
    return /* @__PURE__ */ React3.createElement(Tag, { className: cls, ...edit }, onEdit && /* @__PURE__ */ React3.createElement("span", { style: { margin: "auto" } }, /* @__PURE__ */ React3.createElement(Icon, { name: "plus" })));
  const color = sub?.color || "#6B7280";
  return /* @__PURE__ */ React3.createElement(Tag, { className: cls, style: { background: tint(color) }, ...edit }, /* @__PURE__ */ React3.createElement("span", { className: "s", style: { color } }, sub?.short || slot.code), /* @__PURE__ */ React3.createElement("span", { className: "r" }, sub?.name || "Unknown subject"), /* @__PURE__ */ React3.createElement("span", { className: "r" }, [slot.cls, slot.room].filter(Boolean).join(" · ")));
}
function TimetableGrid({ tt, subjects, onSlot }) {
  const now = /* @__PURE__ */ new Date();
  const today = DAY_INDEX[now.getDay()];
  const mins = now.getHours() * 60 + now.getMinutes();
  const bySub = Object.fromEntries(subjects.map((s) => [s.code, s]));
  return /* @__PURE__ */ React3.createElement("div", { style: { overflowX: "auto" } }, /* @__PURE__ */ React3.createElement("div", { className: "tt", role: "grid", "aria-label": "Weekly timetable" }, /* @__PURE__ */ React3.createElement("div", null), svc2.DAYS.map((d) => /* @__PURE__ */ React3.createElement("div", { key: d, className: "tt-head", style: d === today ? { color: "var(--primary)" } : {} }, d, d === today ? " · today" : "")), svc2.PERIODS.map((p, pi) => {
    const [h, m] = p.split(":").map(Number);
    const isNow = mins >= h * 60 + m && mins < h * 60 + m + 60;
    return /* @__PURE__ */ React3.createElement(React3.Fragment, { key: p }, /* @__PURE__ */ React3.createElement("div", { className: "tt-time" }, p), svc2.DAYS.map((d) => {
      const slot = tt?.[d]?.[pi];
      const sub = slot ? bySub[slot.code] : null;
      return /* @__PURE__ */ React3.createElement(
        Slot,
        {
          key: d,
          slot,
          sub,
          now: d === today && isNow,
          editLabel: `${d} ${p}: ${sub ? sub.name : "empty"} — edit`,
          onEdit: onSlot && (() => onSlot(d, pi))
        }
      );
    }));
  })));
}
var Page = ({ children }) => /* @__PURE__ */ React3.createElement("div", null, /* @__PURE__ */ React3.createElement(PageHead, { title: "Timetable", sub: "Your week, period by period." }), children);
var timetable_default = reactPage2(async (render, ctx) => {
  render(
    /* @__PURE__ */ React3.createElement(Page, null, /* @__PURE__ */ React3.createElement(Card, null, /* @__PURE__ */ React3.createElement(SkeletonBlock, { h: 360 })))
  );
  const me6 = svc2.me();
  if (!me6) {
    render(
      /* @__PURE__ */ React3.createElement(Page, null, /* @__PURE__ */ React3.createElement(Card, null, /* @__PURE__ */ React3.createElement(EmptyState, { title: "No class linked to your account yet", sub: "Ask your admin to add you with the same email you signed up with.", icon: "link-2-off" })))
    );
    return;
  }
  const [tt, subjects] = await Promise.all([svc2.getTimetable(me6.cls), svc2.listSubjects()]);
  if (ctx.isStale()) return;
  const empty = !Object.values(tt).flat().some(Boolean);
  const sub = svc2.isMock() ? "Demo timetable" : svc2.linkedToServer() ? "Published by your college. Updates appear here automatically." : "Saved on this device";
  render(
    /* @__PURE__ */ React3.createElement(Page, null, /* @__PURE__ */ React3.createElement(Card, { title: `${me6.cls} · weekly schedule`, sub }, empty ? /* @__PURE__ */ React3.createElement(EmptyState, { title: "No timetable published yet", sub: "No periods have been added for your section.", icon: "calendar-x" }) : /* @__PURE__ */ React3.createElement(TimetableGrid, { tt, subjects })))
  );
});

// ../frontend/assets/js/pages/classes.jsx
var TONES = ["lavender", "peach", "mint", "pink"];
function AddClassForm({ onAdd }) {
  const [invalid, setInvalid] = useState2(false);
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const name = form.elements.name.value.trim();
    if (!name) {
      setInvalid(true);
      form.elements.name.focus();
      toast2("Enter a class name", { error: true });
      return;
    }
    if (await onAdd(name)) {
      form.reset();
      setInvalid(false);
    }
  };
  return /* @__PURE__ */ React4.createElement("form", { className: "row", style: { gap: 8 }, onSubmit: submit }, /* @__PURE__ */ React4.createElement(
    "input",
    {
      className: `input ${invalid ? "invalid" : ""}`,
      style: { width: 180 },
      name: "name",
      placeholder: "e.g. CSE-E",
      "aria-label": "New class name",
      maxLength: "40"
    }
  ), /* @__PURE__ */ React4.createElement(Button, { label: "Add class", variant: "primary", icon: "plus", type: "submit" }));
}
function Sections({ classes, students, today, onDelete }) {
  if (!classes.length) return /* @__PURE__ */ React4.createElement(EmptyState, { title: "No classes yet", sub: "Add your first section above.", icon: "school" });
  const todayMap = Object.fromEntries(svc3.dailyRecords(today).map((r) => [r.sid, r.status]));
  return /* @__PURE__ */ React4.createElement("div", { className: "grid-auto" }, classes.map((c, i) => {
    const ids = students.filter((s) => s.cls === c);
    const p = ids.filter((s) => ["P", "L"].includes(todayMap[s.id])).length;
    const pct = ids.length ? Math.round(p / ids.length * 100) : null;
    return /* @__PURE__ */ React4.createElement("article", { key: c, className: `tile card ${TONES[i % 4]}` }, /* @__PURE__ */ React4.createElement("div", { className: "tile-top" }, /* @__PURE__ */ React4.createElement("span", { className: "tile-icon" }, /* @__PURE__ */ React4.createElement(Icon, { name: "school" })), /* @__PURE__ */ React4.createElement("button", { className: "row-action", onClick: () => onDelete(c), "aria-label": `Delete ${c}` }, /* @__PURE__ */ React4.createElement(Icon, { name: "trash-2" }))), /* @__PURE__ */ React4.createElement("div", null, /* @__PURE__ */ React4.createElement("div", { className: "tile-name" }, c), /* @__PURE__ */ React4.createElement("div", { className: "tile-meta" }, ids.length, " student", ids.length === 1 ? "" : "s")), /* @__PURE__ */ React4.createElement("div", null, /* @__PURE__ */ React4.createElement("div", { className: "row", style: { justifyContent: "space-between", fontSize: 12.5 } }, /* @__PURE__ */ React4.createElement("span", { className: "tile-meta" }, "Present today"), /* @__PURE__ */ React4.createElement("b", null, pct === null ? "—" : `${pct}%`)), /* @__PURE__ */ React4.createElement("div", { className: "bar", style: { marginTop: 6, background: "var(--on-pastel)" } }, /* @__PURE__ */ React4.createElement("span", { style: { width: `${pct || 0}%` } }))));
  }));
}
function SubjectTeachers({ s }) {
  const gap = { gap: 6 };
  const icon = /* @__PURE__ */ React4.createElement(Icon, { name: "user-round" });
  if (!s.assignments)
    return /* @__PURE__ */ React4.createElement("div", { className: "tile-meta row", style: gap }, icon, " ", s.teacher || "No teacher assigned");
  if (!s.assignments.length)
    return /* @__PURE__ */ React4.createElement("div", { className: "tile-meta row", style: gap }, icon, " Not taught in any class yet");
  return /* @__PURE__ */ React4.createElement("div", { className: "tile-meta", style: { display: "grid", gap: 4 } }, s.assignments.map((a, i) => /* @__PURE__ */ React4.createElement("span", { key: i, className: "row", style: gap }, icon, " ", `${a.cls}: ${a.teacher || "Unknown"}`)));
}
function Subjects({ subjects, onDelete }) {
  if (!subjects.length) return /* @__PURE__ */ React4.createElement(EmptyState, { title: "No subjects", icon: "book-open" });
  return /* @__PURE__ */ React4.createElement("div", { className: "grid-auto" }, subjects.map((s) => /* @__PURE__ */ React4.createElement("article", { key: s.code, className: "tile card", style: { boxShadow: "none", background: "var(--surface-2)" } }, /* @__PURE__ */ React4.createElement("div", { className: "tile-top" }, /* @__PURE__ */ React4.createElement("span", { className: "tile-icon", style: { background: `${s.color}1F`, color: s.color } }, /* @__PURE__ */ React4.createElement(Icon, { name: "book-open" })), s.course === false && /* @__PURE__ */ React4.createElement("button", { className: "row-action", onClick: () => onDelete(s), "aria-label": `Delete ${s.name}`, title: "Not part of the course" }, /* @__PURE__ */ React4.createElement(Icon, { name: "trash-2" }))), /* @__PURE__ */ React4.createElement("div", null, /* @__PURE__ */ React4.createElement("div", { className: "tile-name" }, s.name), /* @__PURE__ */ React4.createElement("div", { className: "tile-meta" }, s.code, s.short && s.short !== s.code ? ` · ${s.short}` : "")), /* @__PURE__ */ React4.createElement(SubjectTeachers, { s }))));
}
function Classes({ data, ttClass, tt, actions }) {
  const { classes = [], students, subjects, today } = data || {};
  const picker = /* @__PURE__ */ React4.createElement(
    "select",
    {
      className: "select",
      style: { width: "auto", minWidth: 160 },
      "aria-label": "Section",
      value: ttClass,
      onChange: (e) => actions.pickClass(e.target.value)
    },
    classes.length ? classes.map((c) => /* @__PURE__ */ React4.createElement("option", { key: c }, c)) : data && /* @__PURE__ */ React4.createElement("option", { value: "" }, "No classes")
  );
  return /* @__PURE__ */ React4.createElement("div", null, /* @__PURE__ */ React4.createElement(PageHead, { title: "Classes", sub: "Sections, the subjects they take, and when they meet." }), /* @__PURE__ */ React4.createElement("div", { className: "stack" }, /* @__PURE__ */ React4.createElement(Card, { title: "Sections", sub: "Each section is a class on the roster.", actions: /* @__PURE__ */ React4.createElement(AddClassForm, { onAdd: actions.addClass }) }, data ? /* @__PURE__ */ React4.createElement(Sections, { classes, students, today, onDelete: actions.deleteClass }) : /* @__PURE__ */ React4.createElement(SkeletonBlock, { h: 140 })), /* @__PURE__ */ React4.createElement(Card, { title: "Subjects", sub: svc3.isMock() ? "Demo subjects" : "The CSE core subjects in this course. Choose who teaches what on the Staff page." }, data ? /* @__PURE__ */ React4.createElement(Subjects, { subjects, onDelete: actions.deleteSubject }) : /* @__PURE__ */ React4.createElement(SkeletonBlock, { h: 120 })), /* @__PURE__ */ React4.createElement(Card, { title: "Timetable", sub: "Click any period to set or clear it.", actions: picker }, data && !ttClass ? /* @__PURE__ */ React4.createElement(EmptyState, { title: "Add a class to build its timetable", icon: "calendar-days" }) : tt ? /* @__PURE__ */ React4.createElement(TimetableGrid, { tt, subjects, onSlot: actions.editSlot }) : /* @__PURE__ */ React4.createElement(SkeletonBlock, { h: 320 }))));
}
var classes_default = reactPage3(async (render, ctx) => {
  let data = null;
  let subjects = [];
  let ttClass = "";
  let tt = null;
  const paint = () => render(/* @__PURE__ */ React4.createElement(Classes, { data, ttClass, tt, actions }));
  async function load() {
    const [classes, students, subs, today] = await Promise.all([
      svc3.listClasses(),
      svc3.listStudents(),
      svc3.listSubjects(),
      svc3.getAttendance({ date: isoDate2() })
    ]);
    if (ctx.isStale()) return;
    subjects = subs;
    data = { classes, students, subjects, today };
    if (!classes.includes(ttClass)) ttClass = classes[0] || "";
    paintTT();
  }
  function paintTT() {
    paint();
    if (!ttClass) return;
    svc3.getTimetable(ttClass).then((now) => {
      tt = now;
      if (!ctx.isStale()) paint();
    });
  }
  function slotModal(day, pi) {
    svc3.getTimetable(ttClass).then((tt2) => {
      const slot = tt2[day][pi];
      const options = svc3.linkedToServer() ? subjects.filter((s) => s.assignments.some((a) => a.cls === ttClass)) : subjects;
      const m = openModal({
        title: `${ttClass} · ${day} ${svc3.PERIODS[pi]}`,
        body: html`<form class="form-grid" id="slot-form">
          <div class="field full">
            <label for="sl-sub">Subject</label
            ><select id="sl-sub" class="select" name="code">
              <option value="">Free period</option>
              ${options.map((s) => html`<option value="${s.code}" ${slot?.code === s.code ? raw("selected") : ""}>${s.short || s.code} · ${s.name}</option>`)}</select
            >${svc3.linkedToServer() ? html`<span class="c-muted" style="font-size:12.5px">Missing a subject? Give it a teacher in ${ttClass} on the Staff page.</span>` : ""}
          </div>
          <div class="field full">
            <label for="sl-room">Room</label><input id="sl-room" class="input" name="room" value="${slot?.room || ""}" placeholder="LH-101" />
          </div>
          <button type="submit" hidden></button>
        </form>`,
        footer: html`${slot ? HtmlButton("Clear", { variant: "danger", attrs: "data-clear" }) : ""}<span class="spacer"></span
          >${HtmlButton("Cancel", { variant: "ghost", attrs: "data-close" })}${HtmlButton("Save", { variant: "primary", attrs: "data-submit" })}`
      });
      const form = $("#slot-form", m.el);
      const done = async (val) => {
        try {
          await svc3.setTimetableSlot(ttClass, day, pi, val);
        } catch (err) {
          return toast2(err.message, { error: true });
        }
        m.close();
        paintTT();
        load();
        toast2("Timetable updated");
      };
      const submit = () => {
        const d = Object.fromEntries(new FormData(form));
        done(d.code ? { code: d.code, room: d.room.trim() } : null);
      };
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        submit();
      });
      $("[data-submit]", m.el).addEventListener("click", submit);
      $("[data-clear]", m.el)?.addEventListener("click", () => done(null));
    });
  }
  const actions = {
    editSlot: slotModal,
    pickClass: (c) => {
      ttClass = c;
      paintTT();
    },
    addClass: async (name) => {
      try {
        await svc3.addClass(name);
      } catch (err) {
        toast2(err.message, { error: true });
        return false;
      }
      toast2(`Class “${name}” added`);
      ttClass = ttClass || name;
      load();
      return true;
    },
    deleteClass: async (c) => {
      const ok = await confirmDialog2({
        title: `Delete ${c}?`,
        message: "Classes can only be deleted once they have no students.",
        confirmLabel: "Delete",
        danger: true
      });
      if (!ok) return;
      try {
        await svc3.deleteClass(c);
        toast2("Class removed");
        load();
      } catch (err) {
        toast2(err.message, { error: true });
      }
    },
    deleteSubject: async (s) => {
      const ok = await confirmDialog2({ title: `Delete ${s.name}?`, message: "Its timetable periods are removed too.", confirmLabel: "Delete", danger: true });
      if (!ok) return;
      try {
        toast2(await svc3.deleteSubject(s.code));
        load();
      } catch (err) {
        toast2(err.message, { error: true });
      }
    }
  };
  paint();
  await load();
});

// ../frontend/assets/js/pages/leaves.jsx
import { parseISO as parseISO2, fmtShort as fmtShort2 } from "../core/html.js";
import React5, { useState as useState3, reactPage as reactPage4 } from "../core/react.js";
import * as svc4 from "../data/services.js";
import { toast as toast3, confirmDialog as confirmDialog3 } from "../components.js";
var fmtRange = (a, b) => a === b ? fmtShort2(parseISO2(a)) : `${fmtShort2(parseISO2(a))} – ${fmtShort2(parseISO2(b))}`;
function LeaveItem({ r, student, onDecide, onRemove }) {
  const s = student || { name: "Unknown student", roll: "—", cls: "—" };
  return /* @__PURE__ */ React5.createElement("div", { className: "leave-item" }, /* @__PURE__ */ React5.createElement(Avatar, { name: s.name, seed: s.email || s.name }), /* @__PURE__ */ React5.createElement("div", { className: "leave-main" }, /* @__PURE__ */ React5.createElement("div", { className: "row", style: { gap: 8 } }, /* @__PURE__ */ React5.createElement("b", null, s.name), /* @__PURE__ */ React5.createElement("span", { className: "leave-meta" }, s.roll, " · ", s.cls)), /* @__PURE__ */ React5.createElement("div", { className: "leave-meta row", style: { gap: 6, marginTop: 2 } }, /* @__PURE__ */ React5.createElement(Icon, { name: "calendar" }), " ", `${fmtRange(r.from, r.to)} · ${r.days} day${r.days === 1 ? "" : "s"} · ${r.type}`), /* @__PURE__ */ React5.createElement("p", { className: "leave-reason" }, r.reason)), /* @__PURE__ */ React5.createElement(StatusPill, { status: r.status }), r.status === "pending" ? /* @__PURE__ */ React5.createElement("div", { className: "row", style: { gap: 8 } }, /* @__PURE__ */ React5.createElement(Button, { label: "Reject", variant: "danger", size: "btn-sm", icon: "x", onClick: () => onDecide(r.id, "rejected") }), /* @__PURE__ */ React5.createElement(Button, { label: "Approve", variant: "success", size: "btn-sm", icon: "check", onClick: () => onDecide(r.id, "approved") })) : /* @__PURE__ */ React5.createElement("div", { className: "row", style: { gap: 10 } }, /* @__PURE__ */ React5.createElement("button", { className: "link-muted", onClick: () => onDecide(r.id, "pending") }, /* @__PURE__ */ React5.createElement(Icon, { name: "undo-2" }), " Undo"), /* @__PURE__ */ React5.createElement("button", { className: "row-action", onClick: () => onRemove(r.id), "aria-label": "Remove this request", title: "Remove from history" }, /* @__PURE__ */ React5.createElement(Icon, { name: "trash-2" }))));
}
function Requests({ requests, students, onDecide, onRemove }) {
  const [filter, setFilter] = useState3("pending");
  const counts = { all: requests.length, pending: 0, approved: 0, rejected: 0 };
  requests.forEach((r) => counts[r.status]++);
  const list = requests.filter((r) => filter === "all" || r.status === filter);
  const byId = Object.fromEntries(students.map((s) => [s.id, s]));
  const tabs = ["pending", "approved", "rejected", "all"].map((v) => ({ value: v, label: `${v[0].toUpperCase() + v.slice(1)} · ${counts[v]}` }));
  return /* @__PURE__ */ React5.createElement(
    Card,
    {
      title: "Requests",
      sub: svc4.isMock() ? "Demo requests" : "Submitted by students from their portal. Your decision shows up on their dashboard.",
      actions: /* @__PURE__ */ React5.createElement(Tabs, { items: tabs, active: filter, onSelect: setFilter, tone: "on-white" })
    },
    list.length ? /* @__PURE__ */ React5.createElement("div", null, list.map((r) => /* @__PURE__ */ React5.createElement(LeaveItem, { key: r.id, r, student: byId[r.sid], onDecide, onRemove }))) : filter === "pending" ? /* @__PURE__ */ React5.createElement(EmptyState, { title: "Nothing waiting for review", sub: "New requests from students will show up here.", icon: "inbox" }) : /* @__PURE__ */ React5.createElement(EmptyState, { title: "No requests here", icon: "list" })
  );
}
var Page2 = ({ children }) => /* @__PURE__ */ React5.createElement("div", null, /* @__PURE__ */ React5.createElement(PageHead, { title: "Leave requests", sub: "Review what your students are waiting on." }), children);
var leaves_default = reactPage4(async (render, ctx) => {
  let students = [], requests = [];
  render(
    /* @__PURE__ */ React5.createElement(Page2, null, /* @__PURE__ */ React5.createElement(Card, null, /* @__PURE__ */ React5.createElement(SkeletonRows, { n: 6 })))
  );
  students = await svc4.listStudents();
  if (ctx.isStale()) return;
  const paint = () => render(
    /* @__PURE__ */ React5.createElement(Page2, null, /* @__PURE__ */ React5.createElement(Requests, { requests, students, onDecide: decide, onRemove: remove }))
  );
  async function loadRequests() {
    requests = await svc4.listLeaveRequests();
    if (!ctx.isStale()) paint();
  }
  const reload = () => loadRequests().catch((e) => toast3(e.message, { error: true }));
  async function decide(id, status) {
    let r;
    try {
      r = await svc4.setLeaveRequestStatus(id, status);
    } catch (e) {
      return toast3(e.message, { error: true });
    }
    const s = students.find((x) => x.id === r.sid);
    toast3(
      r.status === "pending" ? "Moved back to pending" : `${r.status === "approved" ? "Approved" : "Rejected"} ${s ? s.name.split(" ")[0] + "’s" : "the"} request`
    );
    reload();
  }
  async function remove(id) {
    const ok = await confirmDialog3({
      title: "Remove this request?",
      message: "It will be removed for you and for the student.",
      confirmLabel: "Remove",
      danger: true
    });
    if (!ok) return;
    try {
      await svc4.deleteLeaveRequest(id);
      toast3("Request removed");
      reload();
    } catch (e) {
      toast3(e.message, { error: true });
    }
  }
  await loadRequests();
  return svc4.watchLeaveRequests(
    () => requests,
    async (now) => {
      if (now.some((r) => !students.some((s) => s.id === r.sid))) students = await svc4.listStudents();
      requests = now;
      if (!ctx.isStale()) paint();
    }
  );
});

// ../frontend/assets/js/pages/my-attendance.jsx
import { isoDate as isoDate3, parseISO as parseISO3, addDays, fmtShort as fmtShort3, pct1 } from "../core/html.js";
import React7, { reactPage as reactPage5 } from "../core/react.js";
import { ring } from "../core/charts.js";
import * as svc5 from "../data/services.js";

// ../frontend/assets/js/dlco-buddy.jsx
import React6, { useEffect as useEffect2, useRef as useRef2, useState as useState4 } from "../core/react.js";
import { api, getAuth } from "../core/api.js";
var WELCOME = `Hey there! 👋

I’m DLCO Buddy, your academic companion.

Stuck on a programming concept? Preparing for an interview? Need help understanding a difficult subject?

Don’t worry, we’ve got this! Ask me anything related to academics, and let’s figure it out together. 😊`;
var PROMPTS = [
  "Explain a programming concept.",
  "Help me debug my code.",
  "Teach me Data Structures and Algorithms.",
  "Explain Machine Learning.",
  "Prepare me for a technical interview.",
  "Help me understand DBMS."
];
var OFFLINE = "Oops! I’m having a little trouble connecting right now. Please try again in a moment. 😊";
var MAX_CHARS = 4e3;
var KEYWORDS = new Set(
  `abstract and as assert async await bool boolean break byte case catch char class const constexpr continue def default del delete do double elif else enum
  except export extends False final finally float for from func function global goto if implements import in include inline instanceof int interface is lambda let long
  namespace new None nonlocal not null nullptr or package pass private protected public raise return self short signed sizeof static std string String struct super
  switch template this throw throws True true false try typedef typename undefined union unsigned using var virtual void volatile while with yield`.split(/\s+/)
);
var SQL = new Set(
  `add all alter and as asc avg between by case check commit constraint count create database default delete desc distinct drop else end exists foreign from full group
  having in index inner insert int into is join key left like limit max min not null on or order outer primary references right rollback select set sum table then
  union unique update values varchar view when where`.split(/\s+/)
);
function Code({ text, lang }) {
  const sql = /sql/.test(lang);
  const hash = /^(py|python|sh|bash|shell|r|ruby|ya?ml)/.test(lang);
  const comment = sql ? "--.*|/\\*[\\s\\S]*?\\*/" : hash ? "#.*" : "//.*|/\\*[\\s\\S]*?\\*/";
  const token = new RegExp(`(${comment})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`[^\`]*\`)|\\b(\\d[\\w.]*)\\b|([A-Za-z_]\\w*)`, "g");
  const out = [];
  let last = 0;
  for (const m of text.matchAll(token)) {
    const [all, com, str, num, word] = m;
    const cls = com ? "c" : str ? "s" : num ? "n" : (sql ? SQL.has(word.toLowerCase()) : KEYWORDS.has(word)) ? "k" : /^\s*\(/.test(text.slice(m.index + all.length, m.index + all.length + 4)) ? "f" : null;
    if (!cls) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      /* @__PURE__ */ React6.createElement("span", { key: m.index, className: `tok-${cls}` }, all)
    );
    last = m.index + all.length;
  }
  out.push(text.slice(last));
  return /* @__PURE__ */ React6.createElement("code", null, out);
}
function CodeBlock({ text, lang }) {
  const [copied, setCopied] = useState4(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
    }
  };
  return /* @__PURE__ */ React6.createElement("div", { className: "buddy-code" }, /* @__PURE__ */ React6.createElement("div", { className: "buddy-code-head" }, /* @__PURE__ */ React6.createElement("span", null, lang || "code"), /* @__PURE__ */ React6.createElement("button", { type: "button", onClick: copy }, copied ? "Copied" : "Copy")), /* @__PURE__ */ React6.createElement("pre", { tabIndex: 0 }, /* @__PURE__ */ React6.createElement(Code, { text, lang })));
}
function inline(text) {
  const out = [];
  const token = /(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|(?<![\w*])\*([^\s*](?:(?:\*\*[^*\n]+\*\*|[^*\n])*[^\s*])?)\*(?![\w*])|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(token)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = m.index;
    if (m[2]) out.push(/* @__PURE__ */ React6.createElement("code", { key: k, className: "code" }, m[2]));
    else if (m[3]) out.push(/* @__PURE__ */ React6.createElement("strong", { key: k }, inline(m[3])));
    else if (m[4]) out.push(/* @__PURE__ */ React6.createElement("em", { key: k }, inline(m[4])));
    else
      out.push(
        /* @__PURE__ */ React6.createElement("a", { key: k, href: m[6], target: "_blank", rel: "noopener noreferrer nofollow" }, m[5])
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
var FENCE = /^(\s*)(```+|~~~+)\s*([\w+#.-]*)/;
var ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
var HEADING = /^\s*(#{1,6})\s+(.*?)\s*#*$/;
var RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
var TABLE_LINE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
var cells = (line) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
var indentOf = (line) => line.match(/^\s*/)[0].length;
function Markdown({ text }) {
  return /* @__PURE__ */ React6.createElement(React6.Fragment, null, blocks(text.replace(/\r\n/g, "\n").replace(/\t/g, "    ").split("\n")));
}
function blocks(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    let m;
    if (!line.trim()) {
      i++;
    } else if (m = line.match(FENCE)) {
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(m[2]); i++) code.push(lines[i].slice(Math.min(m[1].length, indentOf(lines[i]))));
      i++;
      out.push(/* @__PURE__ */ React6.createElement(CodeBlock, { key, text: code.join("\n"), lang: m[3].toLowerCase() }));
    } else if (m = line.match(HEADING)) {
      out.push(
        /* @__PURE__ */ React6.createElement("p", { key, className: "buddy-h", role: "heading", "aria-level": 4 }, inline(m[2]))
      );
      i++;
    } else if (RULE.test(line)) {
      out.push(/* @__PURE__ */ React6.createElement("hr", { key }));
      i++;
    } else if (line.includes("|") && TABLE_LINE.test(lines[i + 1] || "") && lines[i + 1].includes("|")) {
      const head = cells(line);
      const rows = [];
      for (i += 2; i < lines.length && lines[i].includes("|"); i++) rows.push(cells(lines[i]));
      out.push(
        /* @__PURE__ */ React6.createElement("div", { key, className: "buddy-table" }, /* @__PURE__ */ React6.createElement("table", null, /* @__PURE__ */ React6.createElement("thead", null, /* @__PURE__ */ React6.createElement("tr", null, head.map((c, n) => /* @__PURE__ */ React6.createElement("th", { key: n }, inline(c))))), /* @__PURE__ */ React6.createElement("tbody", null, rows.map((r, n) => /* @__PURE__ */ React6.createElement("tr", { key: n }, head.map((_, c) => /* @__PURE__ */ React6.createElement("td", { key: c }, inline(r[c] || ""))))))))
      );
    } else if (/^\s*>/.test(line)) {
      const quote = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ""));
      out.push(/* @__PURE__ */ React6.createElement("blockquote", { key }, blocks(quote)));
    } else if (m = line.match(ITEM)) {
      const indent = m[1].length;
      const ordered = /\d/.test(m[2]);
      const start = parseInt(m[2], 10) || 1;
      const items = [];
      while (i < lines.length) {
        const it = lines[i].match(ITEM);
        if (it && indentOf(lines[i]) <= indent && /\d/.test(it[2]) === ordered) items.push([it[3]]);
        else if (indentOf(lines[i]) > indent && lines[i].trim()) items[items.length - 1].push(lines[i]);
        else if (!lines[i].trim() && i + 1 < lines.length && (indentOf(lines[i + 1]) > indent || lines[i + 1].match(ITEM) && /\d/.test(lines[i + 1].match(ITEM)[2]) === ordered)) items[items.length - 1].push("");
        else break;
        i++;
      }
      const li = items.map(([first, ...rest], n) => {
        const depth = Math.min(...rest.filter((l) => l.trim()).map(indentOf));
        return /* @__PURE__ */ React6.createElement("li", { key: n }, inline(first), rest.length > 0 && blocks(rest.map((l) => l.slice(depth))));
      });
      out.push(ordered ? /* @__PURE__ */ React6.createElement("ol", { key, start }, li) : /* @__PURE__ */ React6.createElement("ul", { key }, li));
    } else {
      const para = [line];
      for (i++; i < lines.length && lines[i].trim() && ![FENCE, HEADING, ITEM, RULE].some((r) => r.test(lines[i])) && !/^\s*>/.test(lines[i]) && !TABLE_LINE.test(lines[i + 1] || ""); i++) para.push(lines[i]);
      out.push(/* @__PURE__ */ React6.createElement("p", { key }, inline(para.map((l) => l.trim()).join("\n"))));
    }
  }
  return out;
}
var AWAKE_MS = 10 * 60 * 1e3;
var GIVE_UP_MS = 100 * 1e3;
var awakeUntil = 0;
var waking = null;
var stayAwake = () => {
  awakeUntil = Date.now() + AWAKE_MS;
};
async function untilReady() {
  const giveUp = Date.now() + GIVE_UP_MS;
  for (; ; ) {
    try {
      await api("GET", "/chat/ready");
      return stayAwake();
    } catch (e) {
      if (e.code !== "starting" || Date.now() > giveUp) throw e;
      await new Promise((r) => setTimeout(r, 2e3));
    }
  }
}
var wakeUp = async () => {
  if (Date.now() < awakeUntil) return;
  waking ??= untilReady().finally(() => {
    waking = null;
  });
  await waking;
};
var newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
var newChat = () => ({ id: newId(), messages: [], draft: "", busy: false });
var chats = {};
function DlcoBuddy({ user }) {
  const chat = chats[user.id] ??= newChat();
  const [, redraw] = useState4(0);
  const refresh = () => {
    redraw((n) => n + 1);
    chat.changed?.();
  };
  const log = useRef2(null);
  const input = useRef2(null);
  const demo = !!getAuth()?.demo;
  useEffect2(() => {
    if (!demo) wakeUp().catch(() => {
    });
  }, []);
  useEffect2(() => {
    chat.changed = () => redraw((n) => n + 1);
    return () => {
      chat.changed = null;
    };
  }, [chat]);
  useEffect2(() => {
    const el = log.current;
    const last = el.querySelector(".buddy-msg:last-of-type");
    if (!chat.messages.length) return;
    const reply = !chat.busy && last && last.offsetHeight > el.clientHeight;
    el.scrollTo({ top: reply ? last.offsetTop - 12 : el.scrollHeight, behavior: "smooth" });
  }, [chat.messages.length, chat.busy]);
  useEffect2(() => {
    const el = input.current;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 140)}px`;
  }, [chat.draft]);
  const send = async (text) => {
    const message = text.trim();
    if (!message || chat.busy || demo) return;
    chat.messages.push({ from: "me", text: message });
    chat.draft = "";
    chat.busy = true;
    refresh();
    const slow = setTimeout(() => {
      chat.waking = true;
      chat.changed?.();
    }, 2500);
    try {
      await wakeUp();
      clearTimeout(slow);
      chat.waking = false;
      chat.changed?.();
      const { reply } = await api("POST", "/chat", { message, session_id: chat.id });
      stayAwake();
      chat.messages.push({ from: "buddy", text: reply });
    } catch (e) {
      if (e.code === "starting") awakeUntil = 0;
      chat.messages.push({ from: "error", text: e.status ? e.message : OFFLINE });
      chat.draft = chat.draft || message;
    }
    clearTimeout(slow);
    chat.busy = chat.waking = false;
    chat.changed?.();
  };
  const clear = () => {
    api("DELETE", `/chat/${chat.id}`).catch(() => {
    });
    Object.assign(chat, { id: newId(), messages: [], draft: "" });
    refresh();
    input.current.focus();
  };
  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(chat.draft);
    }
  };
  return /* @__PURE__ */ React6.createElement("section", { className: "card flush buddy", "aria-label": "DLCO Buddy chat" }, /* @__PURE__ */ React6.createElement("header", { className: "buddy-head" }, /* @__PURE__ */ React6.createElement("span", { className: "buddy-logo" }, /* @__PURE__ */ React6.createElement(Icon, { name: "graduation-cap" })), /* @__PURE__ */ React6.createElement("div", null, /* @__PURE__ */ React6.createElement("h2", null, "DLCO Buddy"), /* @__PURE__ */ React6.createElement("p", null, "Your friendly academic companion.")), chat.messages.length > 0 && /* @__PURE__ */ React6.createElement("button", { type: "button", className: "buddy-clear", onClick: clear, disabled: chat.busy }, /* @__PURE__ */ React6.createElement(Icon, { name: "trash-2" }), " Clear chat")), /* @__PURE__ */ React6.createElement("div", { className: "buddy-log", ref: log, role: "log", "aria-live": "polite", tabIndex: 0, "aria-label": "Conversation" }, /* @__PURE__ */ React6.createElement("div", { className: "buddy-msg buddy" }, /* @__PURE__ */ React6.createElement(Markdown, { text: WELCOME })), chat.messages.map((m, i) => /* @__PURE__ */ React6.createElement("div", { key: i, className: `buddy-msg ${m.from}` }, m.from === "buddy" ? /* @__PURE__ */ React6.createElement(Markdown, { text: m.text }) : m.text)), chat.busy && /* @__PURE__ */ React6.createElement("div", { className: "buddy-msg buddy buddy-typing", role: "status", "aria-label": "DLCO Buddy is typing" }, /* @__PURE__ */ React6.createElement("i", null), /* @__PURE__ */ React6.createElement("i", null), /* @__PURE__ */ React6.createElement("i", null), chat.waking && /* @__PURE__ */ React6.createElement("span", null, "I’m just waking up. This can take up to a minute… ☕")), !chat.messages.length && /* @__PURE__ */ React6.createElement("div", { className: "buddy-prompts" }, PROMPTS.map((p) => /* @__PURE__ */ React6.createElement("button", { type: "button", key: p, onClick: () => send(p), disabled: demo }, p)))), /* @__PURE__ */ React6.createElement(
    "form",
    {
      className: "buddy-form",
      onSubmit: (e) => {
        e.preventDefault();
        send(chat.draft);
      }
    },
    /* @__PURE__ */ React6.createElement(
      "textarea",
      {
        ref: input,
        className: "textarea",
        rows: 1,
        maxLength: MAX_CHARS,
        "aria-label": "Your question",
        placeholder: demo ? "Sign in with a student account to chat" : "Ask an academic question…",
        disabled: demo,
        value: chat.draft,
        onChange: (e) => {
          chat.draft = e.target.value;
          refresh();
        },
        onKeyDown: onKey
      }
    ),
    /* @__PURE__ */ React6.createElement("button", { type: "submit", className: "btn btn-primary btn-icon", "aria-label": "Send", disabled: demo || chat.busy || !chat.draft.trim() }, /* @__PURE__ */ React6.createElement(Icon, { name: "send" }))
  ), /* @__PURE__ */ React6.createElement("p", { className: "buddy-note" }, "DLCO Buddy can make mistakes, so check important answers. Please don’t share private details."));
}

// ../frontend/assets/js/pages/my-attendance.jsx
var ATTENDED = /* @__PURE__ */ new Set(["P", "L", "LV"]);
function bunk(a, t, p) {
  if (!t) return { pct: null, skip: 0, need: 0 };
  const pct = a / t;
  if (pct >= p) return { pct, skip: Math.floor(a / p - t + 1e-9), need: 0 };
  return { pct, skip: 0, need: Math.ceil((p * t - a) / (1 - p) - 1e-9) };
}
function BunkLine({ skip, need, target }) {
  if (need)
    return /* @__PURE__ */ React7.createElement(React7.Fragment, null, "Attend ", /* @__PURE__ */ React7.createElement("b", null, need), " more class", need === 1 ? "" : "es", " in a row to reach ", target, "%.");
  if (skip)
    return /* @__PURE__ */ React7.createElement(React7.Fragment, null, "You can skip ", /* @__PURE__ */ React7.createElement("b", null, skip), " more class", skip === 1 ? "" : "es", " and stay at ", target, "%.");
  return /* @__PURE__ */ React7.createElement(React7.Fragment, null, "You’re right on ", target, "% — don’t skip the next one.");
}
function RingCard({ title, sub, label, center, centerLabel, chart, rows }) {
  return /* @__PURE__ */ React7.createElement(Card, { title, sub }, /* @__PURE__ */ React7.createElement("div", { className: "ring-wrap" }, /* @__PURE__ */ React7.createElement("div", { className: "ring-box" }, /* @__PURE__ */ React7.createElement(ChartCanvas, { "aria-label": label, draw: (canvas) => ring(canvas, chart) }), /* @__PURE__ */ React7.createElement("div", { className: "ring-center" }, /* @__PURE__ */ React7.createElement("div", null, /* @__PURE__ */ React7.createElement("div", { className: "v" }, center, "%"), /* @__PURE__ */ React7.createElement("div", { className: "l" }, centerLabel)))), /* @__PURE__ */ React7.createElement("div", null, rows.map((r) => /* @__PURE__ */ React7.createElement("div", { key: r.name, className: "subj-row" }, /* @__PURE__ */ React7.createElement("i", { style: { background: r.color } }), /* @__PURE__ */ React7.createElement("span", null, r.name), /* @__PURE__ */ React7.createElement("b", { className: r.bad ? "c-bad" : "" }, r.value))))));
}
function SubjectRing({ subjStats }) {
  const tot = subjStats.reduce((a, s) => ({ h: a.h + s.held, at: a.at + s.attended }), { h: 0, at: 0 });
  const pct = (s) => s.attended / s.held * 100;
  return /* @__PURE__ */ React7.createElement(
    RingCard,
    {
      title: "Subject-wise",
      sub: "Share of classes attended in each subject this term",
      label: "Subject-wise attendance",
      center: pct1(tot.at / tot.h * 100),
      centerLabel: "term average",
      chart: {
        labels: subjStats.map((s) => `${s.subject?.short || s.code} · ${Math.round(pct(s))}%`),
        values: subjStats.map((s) => s.attended),
        colors: subjStats.map((s) => s.subject?.color || "#999")
      },
      rows: subjStats.map((s) => ({ name: s.subject?.name || s.code, color: s.subject?.color || "#999", value: `${Math.round(pct(s))}%`, bad: pct(s) < 75 }))
    }
  );
}
function BreakdownRing({ count, total, overall }) {
  if (!total)
    return /* @__PURE__ */ React7.createElement(Card, { title: "Breakdown", sub: "All your classes so far" }, /* @__PURE__ */ React7.createElement(EmptyState, { title: "No classes recorded yet", icon: "chart-pie" }));
  const parts = [
    ["Present", count("P"), "#22C55E"],
    ["Late", count("L"), "#F59E0B"],
    ["Leave", count("LV"), "#8B5CF6"],
    ["Absent", count("A"), "#F43F5E"]
  ].filter((p) => p[1]);
  return /* @__PURE__ */ React7.createElement(
    RingCard,
    {
      title: "Breakdown",
      sub: "All your classes so far",
      label: "Attendance breakdown",
      center: pct1(overall),
      centerLabel: "overall",
      chart: { labels: parts.map((p) => p[0]), values: parts.map((p) => p[1]), colors: parts.map((p) => p[2]) },
      rows: parts.map(([name, value, color]) => ({ name, value, color }))
    }
  );
}
var HEAT_LEGEND = [
  ["#4ADE80", "Present"],
  ["#FBBF24", "Late"],
  ["#A78BFA", "Leave"],
  ["#FB7185", "Absent"],
  ["var(--surface-3)", "No class"]
];
function Heatmap({ recs }) {
  const map = Object.fromEntries(svc5.dailyRecords(recs).map((r) => [r.date, r.status]));
  const end = /* @__PURE__ */ new Date();
  const oldest = recs.length ? parseISO3(recs[recs.length - 1].date) : end;
  const weeks = Math.min(18, Math.max(6, Math.ceil((end - oldest) / (7 * 864e5)) + 1));
  const start = addDays(end, -(weeks * 7 - 1));
  const firstMonday = addDays(start, -((start.getDay() + 6) % 7));
  const cells2 = [];
  for (let d = new Date(firstMonday); d <= end; d = addDays(d, 1)) {
    const iso = isoDate3(d);
    const st = map[iso];
    cells2.push(
      /* @__PURE__ */ React7.createElement(
        "span",
        {
          key: iso,
          className: `heat-cell ${st ? `h-${st}` : ""}`,
          title: `${fmtShort3(d)} · ${st ? { P: "Present", L: "Late", A: "Absent", LV: "On leave" }[st] : "No class recorded"}`
        }
      )
    );
  }
  const recent = recs.slice(0, 6);
  return /* @__PURE__ */ React7.createElement(Card, { title: "Calendar heatmap", sub: `Last ${weeks} weeks · each square is a day, Monday at the top` }, /* @__PURE__ */ React7.createElement("div", { className: "heat", role: "img", "aria-label": "Daily attendance heatmap" }, cells2), /* @__PURE__ */ React7.createElement("div", { className: "legend" }, HEAT_LEGEND.map(([background, label]) => /* @__PURE__ */ React7.createElement("span", { key: label }, /* @__PURE__ */ React7.createElement("i", { style: { background } }), label))), recent.length > 0 && /* @__PURE__ */ React7.createElement("p", { className: "section-label", style: { marginTop: 20 } }, "Recent classes"), recent.length > 0 && /* @__PURE__ */ React7.createElement("div", { className: "row", style: { gap: 8 } }, recent.map((r, i) => /* @__PURE__ */ React7.createElement(
    "span",
    {
      key: i,
      className: "row",
      style: {
        gap: 6,
        fontSize: 12.5,
        background: "var(--surface-2)",
        border: "1px solid var(--border)",
        borderRadius: 999,
        padding: "4px 6px 4px 12px"
      }
    },
    `${fmtShort3(parseISO3(r.date))}${r.code ? ` · ${r.code}` : ""} `,
    /* @__PURE__ */ React7.createElement(StatusPill, { status: r.status })
  ))));
}
function MyAttendance({ user, me: me6, recs, subjStats }) {
  const count = (s) => recs.filter((r) => r.status === s).length;
  const two = (n) => String(n).padStart(2, "0");
  const total = recs.length;
  const attended = recs.filter((r) => ATTENDED.has(r.status)).length;
  const overall = total ? attended / total * 100 : null;
  return /* @__PURE__ */ React7.createElement("div", null, /* @__PURE__ */ React7.createElement(
    PageHead,
    {
      date: `${me6.roll} · ${me6.cls}`,
      title: "My attendance",
      sub: overall === null ? "No classes recorded yet." : overall >= 75 ? "You’re on track. Keep the streak going." : /* @__PURE__ */ React7.createElement(BunkLine, { ...bunk(attended, total, 0.75), target: 75 })
    }
  ), /* @__PURE__ */ React7.createElement("div", { className: "stats" }, /* @__PURE__ */ React7.createElement(
    StatCard,
    {
      label: "Overall attendance",
      value: overall === null ? "—" : `${pct1(overall)}%`,
      suffix: total ? `${attended} / ${total} classes` : "",
      note: overall === null ? "" : overall >= 75 ? "Above the 75% line" : "Below the 75% line",
      noteIcon: overall >= 75 ? "circle-check" : "triangle-alert",
      noteUp: overall >= 75,
      tone: "lavender",
      wide: true
    }
  ), /* @__PURE__ */ React7.createElement(StatCard, { label: "Late", value: two(count("L")), icon: "clock", note: "Counted as present", tone: "peach" }), /* @__PURE__ */ React7.createElement(StatCard, { label: "On leave", value: two(count("LV")), icon: "calendar", note: "Not counted as absent", tone: "mint" }), /* @__PURE__ */ React7.createElement(
    StatCard,
    {
      label: "Absent",
      value: two(count("A")),
      icon: "user-x",
      note: count("A") ? `Each one costs about ${total ? pct1(100 / total) : 0} pp` : "Perfect so far",
      tone: "pink"
    }
  )), /* @__PURE__ */ React7.createElement("div", { className: "grid-2", style: { marginBottom: 20 } }, /* @__PURE__ */ React7.createElement("div", null, subjStats?.length ? /* @__PURE__ */ React7.createElement(SubjectRing, { subjStats }) : /* @__PURE__ */ React7.createElement(BreakdownRing, { count, total, overall })), /* @__PURE__ */ React7.createElement("div", null, /* @__PURE__ */ React7.createElement(DlcoBuddy, { user }))), /* @__PURE__ */ React7.createElement(Heatmap, { recs }));
}
var my_attendance_default = reactPage5(async (render, ctx) => {
  const me6 = svc5.me();
  if (!me6) {
    render(
      /* @__PURE__ */ React7.createElement("div", null, /* @__PURE__ */ React7.createElement(PageHead, { title: "My attendance" }), /* @__PURE__ */ React7.createElement(Card, null, /* @__PURE__ */ React7.createElement(
        EmptyState,
        {
          title: "Your account isn’t linked to a student record yet",
          icon: "link-2-off",
          sub: `You’re signed in as ${ctx.user.email}. Ask your admin to add you (or fix your email) on their Students page using exactly this address — your attendance, timetable and leave will appear here automatically.`
        }
      )), /* @__PURE__ */ React7.createElement("div", { style: { marginTop: 20 } }, /* @__PURE__ */ React7.createElement(DlcoBuddy, { user: ctx.user })))
    );
    return;
  }
  render(
    /* @__PURE__ */ React7.createElement("div", null, /* @__PURE__ */ React7.createElement(PageHead, { title: "My attendance", sub: `${me6.name} · ${me6.roll} · ${me6.cls}` }), /* @__PURE__ */ React7.createElement(SkeletonStats, null), /* @__PURE__ */ React7.createElement("div", { className: "grid-2", style: { marginBottom: 20 } }, /* @__PURE__ */ React7.createElement(SkeletonBlock, { h: 320 }), /* @__PURE__ */ React7.createElement(SkeletonBlock, { h: 320 })), /* @__PURE__ */ React7.createElement(SkeletonBlock, { h: 220 }))
  );
  const [recs, subjStats] = await Promise.all([svc5.getAttendance(), svc5.getSubjectStats(me6.id)]);
  if (ctx.isStale()) return;
  render(/* @__PURE__ */ React7.createElement(MyAttendance, { user: ctx.user, me: me6, recs, subjStats }));
});

// ../frontend/assets/js/pages/my-subjects.jsx
import { parseISO as parseISO4, fmtShort as fmtShort4 } from "../core/html.js";
import React8, { reactPage as reactPage6 } from "../core/react.js";
import * as svc6 from "../data/services.js";
import { toast as toast4 } from "../components.js";
var PILL = { pending: ["pending", "Waiting for admin"], assigned: ["approved", "Assigned"], declined: ["rejected", "Declined"] };
var small = { fontSize: 12 };
function SubjectPick({ s, r, onWithdraw }) {
  const waiting = r?.status === "pending";
  return /* @__PURE__ */ React8.createElement("div", { className: "subject-pick" }, /* @__PURE__ */ React8.createElement("label", null, waiting ? /* @__PURE__ */ React8.createElement(Icon, { name: "clock" }) : /* @__PURE__ */ React8.createElement("input", { type: "checkbox", name: "subject", value: s.code }), /* @__PURE__ */ React8.createElement("span", null, /* @__PURE__ */ React8.createElement("b", { style: { color: s.color } }, s.code), /* @__PURE__ */ React8.createElement("span", { className: "c-muted" }, s.name))), r && /* @__PURE__ */ React8.createElement("div", { className: "row", style: { gap: 6, justifyContent: "space-between" } }, /* @__PURE__ */ React8.createElement(StatusPill, { status: PILL[r.status][0], label: PILL[r.status][1] }), waiting ? /* @__PURE__ */ React8.createElement("button", { type: "button", className: "row-action", onClick: () => onWithdraw(r.id), "aria-label": `Withdraw ${s.code}`, title: "Withdraw" }, /* @__PURE__ */ React8.createElement(Icon, { name: "x" })) : /* @__PURE__ */ React8.createElement("span", { className: "c-muted", style: small }, fmtShort4(parseISO4(r.createdAt.slice(0, 10))))), waiting && r.adminEmail && /* @__PURE__ */ React8.createElement("span", { className: "c-muted", style: { ...small, overflowWrap: "anywhere" } }, "Sent to ", r.adminEmail));
}
function PickForm({ info: { admin, adminEmail, subjects, requests }, onSubmit, onWithdraw }) {
  const latest = {};
  requests.forEach((r) => {
    latest[r.subject] ||= r;
  });
  const locked = adminEmail ? { readOnly: true, title: "You’re on this admin’s staff" } : {};
  return /* @__PURE__ */ React8.createElement(Card, { title: "CSE core subjects", sub: admin ? `Your admin: ${admin}` : "Only the admin whose email you enter will see your request." }, /* @__PURE__ */ React8.createElement("form", { onSubmit }, /* @__PURE__ */ React8.createElement("div", { className: "grid-auto" }, subjects.map((s) => /* @__PURE__ */ React8.createElement(SubjectPick, { key: s.code, s, r: latest[s.code], onWithdraw }))), /* @__PURE__ */ React8.createElement("div", { className: "row", style: { alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginTop: 16 } }, /* @__PURE__ */ React8.createElement("div", { className: "field", style: { flex: "1 1 260px", maxWidth: 420 } }, /* @__PURE__ */ React8.createElement("label", { htmlFor: "admin-email" }, "Admin’s email"), /* @__PURE__ */ React8.createElement(
    "input",
    {
      id: "admin-email",
      className: "input",
      type: "email",
      name: "adminEmail",
      placeholder: "admin@college.edu",
      autoComplete: "off",
      defaultValue: adminEmail || requests[0]?.adminEmail || "",
      ...locked
    }
  )), /* @__PURE__ */ React8.createElement(Button, { label: "Send to admin", variant: "primary", icon: "send", type: "submit" }))));
}
function Week({ tt, taught }) {
  const any = Object.values(tt).flat().some(Boolean);
  return /* @__PURE__ */ React8.createElement(Card, { title: "Your timetable", sub: any ? "Assigned by your admin. Changes they make show up here." : "" }, any ? /* @__PURE__ */ React8.createElement(TimetableGrid, { tt, subjects: taught }) : /* @__PURE__ */ React8.createElement(EmptyState, { title: "No timetable assigned yet", sub: "It appears here once your admin assigns your class and periods.", icon: "calendar-clock" }));
}
function MySubjects({ data, version, onSubmit, onWithdraw }) {
  return /* @__PURE__ */ React8.createElement("div", null, /* @__PURE__ */ React8.createElement(
    PageHead,
    {
      title: "Which subjects would you like to teach?",
      sub: "Pick one or more and enter your admin’s email. They receive the request and assign your class and timetable."
    },
    /* @__PURE__ */ React8.createElement("div", { className: "page-actions" }, /* @__PURE__ */ React8.createElement(LinkButton, { label: "Go to attendance", href: "#/attendance", icon: "clipboard-check" }))
  ), /* @__PURE__ */ React8.createElement("div", { className: "stack" }, /* @__PURE__ */ React8.createElement("div", null, data ? /* @__PURE__ */ React8.createElement(PickForm, { key: version, info: data.info, onSubmit, onWithdraw }) : /* @__PURE__ */ React8.createElement(SkeletonBlock, { h: 260 })), /* @__PURE__ */ React8.createElement("div", null, data ? /* @__PURE__ */ React8.createElement(Week, { tt: data.tt, taught: data.taught }) : /* @__PURE__ */ React8.createElement(SkeletonBlock, { h: 320 }))));
}
var my_subjects_default = reactPage6(async (render, ctx) => {
  let data = null;
  let version = 0;
  const paint = () => render(/* @__PURE__ */ React8.createElement(MySubjects, { data, version, onSubmit: submit, onWithdraw: withdraw }));
  async function load() {
    const [info, tt, taught] = await Promise.all([svc6.getSubjectRequests(), svc6.getMyTimetable(), svc6.listSubjects()]);
    if (ctx.isStale()) return;
    data = { info, tt, taught };
    version++;
    paint();
  }
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const picked = new FormData(form).getAll("subject");
    const email = form.elements.adminEmail.value.trim();
    if (!picked.length) return toast4("Choose at least one subject", { error: true });
    if (!email) {
      form.elements.adminEmail.focus();
      return toast4("Enter your admin’s email", { error: true });
    }
    try {
      toast4((await svc6.requestSubjects(picked, email)).message);
      await load();
    } catch (err) {
      toast4(err.message, { error: true });
    }
  }
  async function withdraw(id) {
    try {
      await svc6.removeSubjectRequest(id);
      await load();
    } catch (err) {
      toast4(err.message, { error: true });
    }
  }
  paint();
  await load();
});

// ../frontend/assets/js/pages/profile.jsx
import React9, { useState as useState5, reactPage as reactPage7 } from "../core/react.js";
import * as svc7 from "../data/services.js";
import { getAuth as getAuth2, saveAuth, isStaff, api as api2 } from "../core/api.js";
import { toast as toast5 } from "../components.js";
import { getProfile, saveProfile } from "../auth.js";
import { roleLabel } from "../shell.js";
function Field({ id, label, full, ...input }) {
  return /* @__PURE__ */ React9.createElement("div", { className: full ? "field full" : "field" }, /* @__PURE__ */ React9.createElement("label", { htmlFor: id }, label), /* @__PURE__ */ React9.createElement("input", { id, className: "input", ...input }));
}
function Profile({ initial, user, me: me6, fallbackName, onSave }) {
  const [form, setForm] = useState5(initial);
  const [saving, setSaving] = useState5(false);
  const bind = (key) => ({
    name: key,
    value: form[key],
    onChange: (e) => {
      const { value } = e.target;
      setForm((f) => ({ ...f, [key]: value }));
    }
  });
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone.trim() });
    } finally {
      setSaving(false);
    }
  };
  const name = `${form.firstName} ${form.lastName}`.trim() || fallbackName;
  return /* @__PURE__ */ React9.createElement("div", null, /* @__PURE__ */ React9.createElement(PageHead, { title: "Profile", sub: "How you appear across the app." }), /* @__PURE__ */ React9.createElement("div", { className: "grid-main" }, /* @__PURE__ */ React9.createElement(Card, { title: "Your details" }, /* @__PURE__ */ React9.createElement("form", { className: "form-grid", noValidate: true, onSubmit: submit }, /* @__PURE__ */ React9.createElement(Field, { id: "p-first", label: "First name", ...bind("firstName") }), /* @__PURE__ */ React9.createElement(Field, { id: "p-last", label: "Last name", ...bind("lastName") }), /* @__PURE__ */ React9.createElement(Field, { id: "p-phone", label: "Phone", full: true, placeholder: "+91 98765 43210", ...bind("phone") }), /* @__PURE__ */ React9.createElement(Field, { id: "p-email", label: "Email", full: true, value: user.email, disabled: true }), /* @__PURE__ */ React9.createElement("div", { className: "full row", style: { justifyContent: "flex-end" } }, /* @__PURE__ */ React9.createElement(Button, { label: saving ? "Saving…" : "Save", variant: "primary", icon: "check", type: "submit", disabled: saving })))), /* @__PURE__ */ React9.createElement("section", { className: "card lavender", style: { textAlign: "center" } }, /* @__PURE__ */ React9.createElement("div", { style: { display: "grid", placeItems: "center", gap: 10, padding: "10px 0" } }, /* @__PURE__ */ React9.createElement(Avatar, { name, size: "xl", seed: user.email }), /* @__PURE__ */ React9.createElement("div", null, /* @__PURE__ */ React9.createElement("div", { className: "tile-name" }, name), /* @__PURE__ */ React9.createElement("div", { className: "tile-meta" }, user.email)), /* @__PURE__ */ React9.createElement("span", { className: "pill pill-leave" }, roleLabel(user)), me6 && /* @__PURE__ */ React9.createElement("div", { className: "tile-meta" }, me6.roll, " · ", me6.cls)))));
}
async function saveDetails(user, details) {
  saveProfile(user.email, details);
  if (!getAuth2().demo && !svc7.isMock()) {
    try {
      const { user: updated } = await api2("PUT", "/profile", details);
      saveAuth({ ...getAuth2(), user: { ...getAuth2().user, ...updated } });
    } catch (err) {
      return toast5(err.message, { error: true });
    }
  }
  toast5("Profile saved — refresh to update the avatar menu");
}
function Settings({ user }) {
  const mock = svc7.getSource() === "mock";
  const { demo } = getAuth2();
  const toggleDemo = (e) => {
    svc7.chooseDemo(e.target.checked);
    location.reload();
  };
  const reset = () => {
    svc7.resetDemo();
    toast5("Demo data reset");
    setTimeout(() => location.reload(), 600);
  };
  return /* @__PURE__ */ React9.createElement("div", null, /* @__PURE__ */ React9.createElement(PageHead, { title: "Settings", sub: "Where your data comes from." }), /* @__PURE__ */ React9.createElement("div", { className: "stack", style: { maxWidth: 720 } }, /* @__PURE__ */ React9.createElement(Card, { title: "Data source" }, /* @__PURE__ */ React9.createElement("dl", { className: "kv" }, /* @__PURE__ */ React9.createElement("dt", null, "Currently using"), /* @__PURE__ */ React9.createElement("dd", null, mock ? "Generated demo data" : "Your server (Express + Supabase)"), /* @__PURE__ */ React9.createElement("dt", null, "Signed in as"), /* @__PURE__ */ React9.createElement("dd", null, user.email, " (", user.role, ")")), isStaff() && /* @__PURE__ */ React9.createElement("label", { className: "row", style: { marginTop: 18, gap: 10, cursor: "pointer" } }, /* @__PURE__ */ React9.createElement("input", { type: "checkbox", defaultChecked: !!(svc7.demoChosen() || demo), disabled: !!demo, onChange: toggleDemo }), /* @__PURE__ */ React9.createElement("span", null, /* @__PURE__ */ React9.createElement("b", null, "Use demo data"), /* @__PURE__ */ React9.createElement("div", { className: "c-muted", style: { fontSize: 12.5 } }, "Preview the app with 184 generated students. Nothing is sent to the server. Only affects your account.")))), mock && /* @__PURE__ */ React9.createElement(
    Card,
    {
      title: "Demo data",
      sub: "Changes you make in demo mode are saved in this browser.",
      actions: /* @__PURE__ */ React9.createElement(Button, { label: "Reset demo data", variant: "danger", icon: "rotate-ccw", onClick: reset })
    }
  )));
}
var profile_default = reactPage7(async (render, ctx) => {
  const user = getAuth2().user;
  if (ctx.route !== "profile") {
    render(/* @__PURE__ */ React9.createElement(Settings, { user }));
    return;
  }
  const local = getProfile(user.email) || {};
  const [first = "", ...rest] = String(user.name || "").split(" ");
  const initial = { firstName: local.firstName || first, lastName: local.lastName || rest.join(" "), phone: local.phone || user.phone || "" };
  render(/* @__PURE__ */ React9.createElement(Profile, { initial, user, me: svc7.me(), fallbackName: ctx.name, onSave: (details) => saveDetails(user, details) }));
});

// ../frontend/assets/js/pages/student-overview.jsx
import { isoDate as isoDate4, addDays as addDays2, fmtLong, fmtDow, parseISO as parseISO5, fmtShort as fmtShort5, pct1 as pct12 } from "../core/html.js";
import React10, { reactPage as reactPage8 } from "../core/react.js";
import { weekBars } from "../core/charts.js";
import * as svc8 from "../data/services.js";
var DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var weekLabel = (s) => ({ P: "Present", L: "Late", LV: "Leave", A: "Absent" })[s] || "";
var muted = { fontSize: 12 };
function Page3({ name, today, stats, left, right }) {
  return /* @__PURE__ */ React10.createElement("div", null, /* @__PURE__ */ React10.createElement(PageHead, { date: fmtLong(today), title: `Hi ${name.split(" ")[0]}. Good to see you.`, sub: "Here’s where your attendance stands today." }, /* @__PURE__ */ React10.createElement("div", { className: "page-actions" }, /* @__PURE__ */ React10.createElement(LinkButton, { label: "Apply for leave", href: "#/apply-leave", icon: "send" }), /* @__PURE__ */ React10.createElement(LinkButton, { label: "My attendance", href: "#/my-attendance", variant: "primary", icon: "chart-pie" }))), stats, /* @__PURE__ */ React10.createElement("div", { className: "grid-main" }, /* @__PURE__ */ React10.createElement("div", { className: "stack" }, left), /* @__PURE__ */ React10.createElement("div", { className: "stack" }, right)));
}
function WeekCard({ today, map }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays2(today, i - 6));
  const label = (_, i) => weekLabel(map[isoDate4(days[i])]?.status);
  const draw = (canvas) => weekBars(canvas, {
    labels: days.map((d, i) => i === 6 ? "Today" : fmtDow(d)),
    values: days.map((d) => {
      const r = map[isoDate4(d)];
      return r ? ["P", "L", "LV"].includes(r.status) ? 100 : 0 : null;
    }),
    format: label,
    tooltipLabel: label
  });
  return /* @__PURE__ */ React10.createElement(Card, { title: "Your week", sub: "A full bar for each day you were there" }, /* @__PURE__ */ React10.createElement("div", { className: "chart-box" }, /* @__PURE__ */ React10.createElement(ChartCanvas, { "aria-label": "Your last 7 days", draw })), /* @__PURE__ */ React10.createElement("div", { className: "row", style: { gap: 8, marginTop: 14 } }, days.map((d) => /* @__PURE__ */ React10.createElement("span", { key: isoDate4(d), className: "row", style: { gap: 6, fontSize: 12 } }, fmtDow(d), " ", /* @__PURE__ */ React10.createElement(StatusPill, { status: map[isoDate4(d)]?.status || "none" })))));
}
function TodayClasses({ me: me6, todays, bySub }) {
  return /* @__PURE__ */ React10.createElement(Card, { title: "Today’s classes", sub: me6.cls }, todays.length ? /* @__PURE__ */ React10.createElement("div", null, todays.map(({ slot, time }) => {
    const s = bySub[slot.code];
    const color = s?.color || "#6B7280";
    return /* @__PURE__ */ React10.createElement("div", { key: time, className: "mark-row" }, /* @__PURE__ */ React10.createElement("span", { className: "tile-icon", style: { background: `${color}1F`, color } }, /* @__PURE__ */ React10.createElement(Icon, { name: "book-open" })), /* @__PURE__ */ React10.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React10.createElement("div", { style: { fontWeight: 600 } }, s?.name || slot.code), /* @__PURE__ */ React10.createElement("div", { className: "c-muted", style: muted }, s?.teacher || "", slot.room ? ` · ${slot.room}` : "")), /* @__PURE__ */ React10.createElement("b", { style: { fontVariantNumeric: "tabular-nums" } }, time));
  })) : /* @__PURE__ */ React10.createElement(EmptyState, { title: "No classes scheduled today", icon: "coffee" }));
}
function WarningCard({ warn, count }) {
  return /* @__PURE__ */ React10.createElement("section", { className: "card pink", role: "status" }, /* @__PURE__ */ React10.createElement("div", { className: "mint-row" }, /* @__PURE__ */ React10.createElement("span", { className: "mint-icon", style: { color: "var(--bad-fg)" } }, /* @__PURE__ */ React10.createElement(Icon, { name: "triangle-alert" })), /* @__PURE__ */ React10.createElement("div", null, /* @__PURE__ */ React10.createElement("div", { className: "mint-title" }, "Low-attendance warning"), /* @__PURE__ */ React10.createElement("div", { className: "mint-sub" }, warn.message || "Your attendance is below the required 75%. Please attend regularly."), /* @__PURE__ */ React10.createElement("div", { className: "c-muted", style: { fontSize: 12, marginTop: 4 } }, "Sent ", fmtShort5(parseISO5(warn.createdAt.slice(0, 10))), count > 1 ? ` · ${count} warnings this term` : ""))));
}
function LeaveCard({ requests }) {
  return /* @__PURE__ */ React10.createElement(
    Card,
    {
      title: "Leave requests",
      actions: /* @__PURE__ */ React10.createElement("a", { className: "link-muted", href: "#/apply-leave" }, "New ", /* @__PURE__ */ React10.createElement(Icon, { name: "arrow-up-right" }))
    },
    requests.length ? /* @__PURE__ */ React10.createElement("div", null, requests.slice(0, 4).map((r) => /* @__PURE__ */ React10.createElement("div", { key: r.id, className: "row", style: { justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border)" } }, /* @__PURE__ */ React10.createElement("span", null, /* @__PURE__ */ React10.createElement("b", { style: { fontSize: 13 } }, r.type), /* @__PURE__ */ React10.createElement("div", { className: "c-muted", style: muted }, fmtShort5(parseISO5(r.from)), r.to !== r.from ? ` – ${fmtShort5(parseISO5(r.to))}` : "", r.note ? ` · ${r.note}` : "")), /* @__PURE__ */ React10.createElement(StatusPill, { status: r.status })))) : /* @__PURE__ */ React10.createElement(EmptyState, { title: "No requests yet", icon: "inbox" })
  );
}
var student_overview_default = reactPage8(async (render, ctx) => {
  const today = /* @__PURE__ */ new Date();
  const page = (parts) => render(/* @__PURE__ */ React10.createElement(Page3, { name: ctx.name, today, ...parts }));
  page({
    stats: /* @__PURE__ */ React10.createElement(SkeletonStats, null),
    left: /* @__PURE__ */ React10.createElement(SkeletonBlock, { h: 300 }),
    right: [/* @__PURE__ */ React10.createElement(SkeletonBlock, { key: "a", h: 180 }), /* @__PURE__ */ React10.createElement(SkeletonBlock, { key: "b", h: 140 })]
  });
  const me6 = svc8.me();
  if (!me6) {
    page({
      left: /* @__PURE__ */ React10.createElement(Card, null, /* @__PURE__ */ React10.createElement(
        EmptyState,
        {
          title: "Your account isn’t linked to a student record yet",
          sub: "Ask your admin to add you with the email you signed up with.",
          icon: "link-2-off"
        }
      ))
    });
    return;
  }
  const [recs, tt, subjects, requests, warnings] = await Promise.all([
    svc8.getAttendance(),
    svc8.getTimetable(me6.cls),
    svc8.listSubjects(),
    svc8.listLeaveRequests().catch(() => []),
    svc8.myWarnings().catch(() => [])
  ]);
  if (ctx.isStale()) return;
  const daily = svc8.dailyRecords(recs);
  const map = Object.fromEntries(daily.map((r) => [r.date, r]));
  const todayRec = map[isoDate4(today)];
  const total = recs.length;
  const attended = recs.filter((r) => ["P", "L", "LV"].includes(r.status)).length;
  const overall = total ? attended / total * 100 : null;
  let streak = 0;
  for (const r of daily) {
    if (r.status === "P" || r.status === "L") streak++;
    else break;
  }
  const b = bunk(attended, total, 0.75);
  const two = (n) => String(n).padStart(2, "0");
  const bySub = Object.fromEntries(subjects.map((s) => [s.code, s]));
  const todays = (tt[DAY[today.getDay()]] || []).map((slot, i) => ({ slot, time: svc8.PERIODS[i] })).filter((x) => x.slot);
  const pending = requests.filter((r) => r.status === "pending");
  page({
    stats: /* @__PURE__ */ React10.createElement("div", { className: "stats" }, /* @__PURE__ */ React10.createElement(
      StatCard,
      {
        label: "Today",
        value: todayRec ? { P: "Present", L: "Late", A: "Absent", LV: "On leave" }[todayRec.status] : "Not marked",
        suffix: todayRec?.checkIn ? `in at ${todayRec.checkIn}` : "",
        note: todayRec ? "Marked by your teacher" : "Your teacher hasn’t marked today yet",
        noteIcon: "info",
        tone: "lavender",
        wide: true
      }
    ), /* @__PURE__ */ React10.createElement(
      StatCard,
      {
        label: "Overall",
        value: overall === null ? "—" : `${Math.round(overall)}%`,
        icon: "percent",
        note: `${attended} of ${total} classes`,
        tone: "peach"
      }
    ), /* @__PURE__ */ React10.createElement(StatCard, { label: "Streak", value: two(streak), icon: "flame", note: streak ? "Days present in a row" : "Start a new streak today", tone: "mint" }), /* @__PURE__ */ React10.createElement(StatCard, { label: "Absences", value: two(recs.filter((r) => r.status === "A").length), icon: "user-x", note: "Leave doesn’t count here", tone: "pink" })),
    left: [/* @__PURE__ */ React10.createElement(WeekCard, { key: "week", today, map }), /* @__PURE__ */ React10.createElement(TodayClasses, { key: "today", me: me6, todays, bySub })],
    right: [
      warnings[0] && /* @__PURE__ */ React10.createElement(WarningCard, { key: "warn", warn: warnings[0], count: warnings.length }),
      /* @__PURE__ */ React10.createElement("section", { key: "bunk", className: "card purple" }, /* @__PURE__ */ React10.createElement("div", { className: "follow-title" }, "Bunk check ", /* @__PURE__ */ React10.createElement(Icon, { name: "sparkles" })), /* @__PURE__ */ React10.createElement("p", { className: "follow-text" }, total ? /* @__PURE__ */ React10.createElement(BunkLine, { ...b, target: 75 }) : "Once classes are recorded you’ll see how many you can miss."), /* @__PURE__ */ React10.createElement(LinkButton, { label: "View my attendance", href: "#/my-attendance", variant: "white", iconRight: "arrow-right" })),
      /* @__PURE__ */ React10.createElement(LeaveCard, { key: "leave", requests }),
      /* @__PURE__ */ React10.createElement("section", { key: "goal", className: "card mint" }, /* @__PURE__ */ React10.createElement("div", { className: "mint-row" }, /* @__PURE__ */ React10.createElement("span", { className: "mint-icon" }, /* @__PURE__ */ React10.createElement(Icon, { name: "target" })), /* @__PURE__ */ React10.createElement("div", null, /* @__PURE__ */ React10.createElement("div", { className: "mint-title" }, overall === null ? "Goal: 75%" : overall >= 75 ? "Above the 75% line." : "Below the 75% line."), /* @__PURE__ */ React10.createElement("div", { className: "mint-sub" }, pending.length ? `${pending.length} leave request${pending.length === 1 ? "" : "s"} awaiting review` : "No pending leave requests", overall !== null ? ` · ${pct12(overall)}% overall` : ""))))
    ]
  });
});
export {
  apply_leave_default as "apply-leave",
  classes_default as classes,
  leaves_default as leaves,
  my_attendance_default as "my-attendance",
  my_subjects_default as "my-subjects",
  profile_default as profile,
  student_overview_default as "student-overview",
  timetable_default as timetable
};
