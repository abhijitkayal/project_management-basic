"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import io from "socket.io-client";

export const dynamic = "force-dynamic";

const priorityStyles = {
  high:   { label: "HIGH",   tone: "border-red-300   bg-red-50   text-red-700   dark:border-red-800   dark:bg-red-950/40   dark:text-red-400"   },
  medium: { label: "MEDIUM", tone: "border-amber-300  bg-amber-50  text-amber-700  dark:border-amber-800  dark:bg-amber-950/40  dark:text-amber-400"  },
  low:    { label: "LOW",    tone: "border-green-300  bg-green-50  text-green-700  dark:border-green-800  dark:bg-green-950/40  dark:text-green-400"  },
};

const statusStyles = {
  "open":        "border-gray-300   bg-gray-100   text-gray-700   dark:border-white/20  dark:bg-white/10  dark:text-gray-300",
  "in-progress": "border-amber-300  bg-amber-50   text-amber-700  dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-400",
  "closed":      "border-gray-200   bg-gray-50    text-gray-500   dark:border-white/10  dark:bg-white/5   dark:text-gray-500",
};

const roleNotes = {
  admin:    "Monitor the queue, assign work, and close tickets when the issue is resolved.",
  employee: "Take ownership of open requests, update progress, and collaborate with clients.",
  client:   "Create support requests and follow updates on your own tickets.",
  vendor:   "Track requests, coordinate with the team, and keep partner work moving.",
};

function formatUser(user) {
  if (!user) return "Unassigned";
  return user.name || user.email || "Unknown user";
}

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function normalizeTicket(ticket) {
  return {
    ...ticket,
    _id: ticket._id?.toString?.() ?? ticket._id,
    createdBy: ticket.createdBy || null,
    assignedTo: ticket.assignedTo || [],
    assignedVendor: ticket.assignedVendor || [],
  };
}

function resolveProjectTitle(project, projects = []) {
  if (!project) return "—";
  if (typeof project === "string") {
    return projects.find((item) => (item._id || item.id) === project)?.title || "—";
  }
  return project.title || project.name || "—";
}

function isClientOrEmployee(role) {
  return role === "client" || role === "employee" || role === "vendor";
}

/* ── Reusable checkbox dropdown ── */
function CheckboxDropdown({ label, options, value = [], onChange, emptyLabel = "No options available", className = "" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const selectedLabels = value
    .map((id) => options.find((o) => o._id === id))
    .filter(Boolean)
    .map((o) => o.name || o.email);

  return (
    <div className={`relative ${className}`} ref={ref}>
      {label && (
        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
          {label}
        </label>
      )}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 px-3 text-sm text-gray-900 dark:text-white outline-none transition focus:border-gray-400 dark:focus:border-white/30 focus:ring-2 focus:ring-gray-100 dark:focus:ring-white/10"
      >
        <span className={value.length === 0 ? "text-gray-400 dark:text-white/30" : ""}>
          {value.length === 0 ? "Select..." : `${value.length} selected`}
        </span>
        <svg className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {value.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {selectedLabels.map((name, i) => (
            <span key={i} className="rounded-full border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:text-gray-300">
              {name}
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-1.5 shadow-lg">
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400">{emptyLabel}</div>
          ) : (
            options.map((opt) => {
              const checked = value.includes(opt._id);
              return (
                <label
                  key={opt._id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm transition hover:bg-gray-100 dark:hover:bg-white/5 ${checked ? "bg-gray-50 dark:bg-white/10" : ""}`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-gray-300 text-gray-900 accent-gray-900 dark:border-white/20 dark:accent-white"
                    checked={checked}
                    onChange={() => {
                      const next = checked ? value.filter((id) => id !== opt._id) : [...value, opt._id];
                      onChange(next);
                    }}
                  />
                  <span className="text-gray-900 dark:text-white">{opt.name || opt.email}</span>
                  {opt.employeeRole && (
                    <span className="ml-auto text-[10px] uppercase tracking-wider text-gray-400">{opt.employeeRole}</span>
                  )}
                </label>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

/* ── Shared input classes ── */
const inputCls = `h-10 w-full rounded-lg border border-gray-200 dark:border-white/10
  bg-gray-50 dark:bg-white/5 px-3 text-sm
  text-gray-900 dark:text-white
  placeholder:text-gray-400 dark:placeholder:text-white/30
  outline-none focus:border-gray-400 dark:focus:border-white/30
  focus:ring-2 focus:ring-gray-100 dark:focus:ring-white/10 transition-all`;

const textareaCls = `w-full rounded-lg border border-gray-200 dark:border-white/10
  bg-gray-50 dark:bg-white/5 px-3 py-2 text-sm
  text-gray-900 dark:text-white
  placeholder:text-gray-400 dark:placeholder:text-white/30
  outline-none focus:border-gray-400 dark:focus:border-white/30
  focus:ring-2 focus:ring-gray-100 dark:focus:ring-white/10 transition-all resize-none`;

const sectionCls = `min-w-0 rounded-2xl border border-gray-200 dark:border-white/10
  bg-white dark:bg-zinc-900 p-5 shadow-sm`;

/* ── Create Ticket Form ── */
function CreateTicketForm({
  forClient = false,
  actionLoading,
  createForm,
  projects,
  isAdmin,
  isEmployee,
  isVendor,
  onSubmit,
  onChange,
  employees = [],
  vendors = [],
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="space-y-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 p-4"
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
        {forClient ? "New support request" : "Create ticket"}
      </p>

      <input
        className={inputCls}
        placeholder="Short, descriptive title"
        value={createForm.title}
        onChange={(e) => onChange((c) => ({ ...c, title: e.target.value }))}
        required
      />

      <select
        className={inputCls}
        value={createForm.project}
        onChange={(e) => onChange((c) => ({ ...c, project: e.target.value }))}
        required
      >
        {projects.length === 0 && <option value="" className="text-black">No accessible projects</option>}
        {projects.map((p) => (
          <option key={p._id} value={p._id} className="text-black">{p.title}</option>
        ))}
      </select>

      <textarea
        className={`${textareaCls} min-h-24`}
        placeholder="Describe the issue, request, or context…"
        value={createForm.description}
        onChange={(e) => onChange((c) => ({ ...c, description: e.target.value }))}
        required
      />

      {!forClient ? (
        <div className="space-y-3">
          <select
            className={inputCls}
            value={createForm.priority}
            onChange={(e) => onChange((c) => ({ ...c, priority: e.target.value }))}
          >
            <option value="low" className="text-black">🟢 Low priority</option>
            <option value="medium" className="text-black">🟡 Medium priority</option>
            <option value="high" className="text-black">🔴 High priority</option>
          </select>

          {isAdmin || isEmployee ? (
            <div className="space-y-2">
              <CheckboxDropdown
                label="Assign employees"
                options={employees.filter((u) => ["employee", "admin"].includes(u.role))}
                value={createForm.assignedTo || []}
                onChange={(val) => onChange((c) => ({ ...c, assignedTo: val }))}
                emptyLabel="No employees available"
              />
              <CheckboxDropdown
                label="Assign vendors"
                options={vendors}
                value={createForm.assignedVendor || []}
                onChange={(val) => onChange((c) => ({ ...c, assignedVendor: val }))}
                emptyLabel="No vendors available"
              />
            </div>
          ) : isVendor ? (
            <div className="flex h-10 items-center rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 text-xs text-gray-500 dark:text-gray-400">
              Vendor tickets cannot be assigned
            </div>
          ) : (
            <div className="flex h-10 items-center rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 text-xs text-gray-500 dark:text-gray-400">
              Assigned after review
            </div>
          )}
        </div>
      ) : (
        <div className="flex h-10 items-center rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 text-xs text-gray-500 dark:text-gray-400">
          Priority is set by support after review.
        </div>
      )}

      <button
        type="submit"
        disabled={actionLoading || !projects.length || !createForm.project}
        className="flex h-10 w-full items-center justify-center rounded-lg
          bg-gray-900 text-white dark:bg-white dark:text-black
          text-sm font-semibold hover:opacity-90 transition-opacity
          disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {actionLoading ? "Creating…" : "Create ticket"}
      </button>
    </form>
  );
}

/* ══════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════ */
export default function TicketsPage() {
  const [session, setSession]             = useState(null);
  const [tickets, setTickets]             = useState([]);
  const [projects, setProjects]           = useState([]);
  const [users, setUsers]                 = useState([]);
  const [employees, setEmployees]         = useState([]);
  const [vendors, setVendors]             = useState([]);
  const [selectedId, setSelectedId]       = useState("");
  const [loading, setLoading]             = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError]                 = useState("");
  const [notice, setNotice]               = useState("");
  const [showCreateTicket, setShowCreateTicket] = useState(false);
  const socketRef = useRef(null);
  // Auto-dismiss toast after 4 s
  useEffect(() => {
    if (!error && !notice) return;
    const t = setTimeout(() => { setError(""); setNotice(""); }, 4000);
    return () => clearTimeout(t);
  }, [error, notice]);

  const [createForm, setCreateForm] = useState({
    title: "", description: "", priority: "medium", assignedTo: [], assignedVendor: [], project: "",
  });
  const [replyForm, setReplyForm]   = useState({ message: "", file: null });
  const [ticketForm, setTicketForm] = useState({ status: "", priority: "", assignedTo: [], assignedVendor: [] });

  const selectedTicket = useMemo(
    () => tickets.find((t) => t._id === selectedId) || null,
    [tickets, selectedId]
  );

  // Scroll messages to bottom when ticket changes
  const messagesEndRef = useRef(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedTicket?.messages?.length, selectedId]);

  useEffect(() => { loadEverything(); }, []);

  useEffect(() => {
    if (selectedTicket) {
      setTicketForm({
        status:         selectedTicket.status   || "open",
        priority:       selectedTicket.priority || "medium",
        assignedTo:     (selectedTicket.assignedTo     || []).map((u) => u._id || u),
        assignedVendor: (selectedTicket.assignedVendor || []).map((u) => u._id || u),
      });
    }
  }, [selectedTicket?._id]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, { transports: ["websocket", "polling"], auth: { userId } });
    socketRef.current = socket;
    socket.emit("join", { userId });

    socket.on("ticket-updated", (payload) => {
      if (!payload?.ticket) return;
      const incoming = normalizeTicket(payload.ticket);
      setTickets((cur) => {
        const exists = cur.some((t) => t._id === incoming._id);
        return exists ? cur.map((t) => (t._id === incoming._id ? incoming : t)) : [incoming, ...cur];
      });
      setNotice(payload.changeType === "created" ? "New ticket arrived." : "Ticket updated in realtime.");
    });

    socket.on("notification", (payload) => {
      if (payload?.type === "ticket") setNotice(payload.text || "Ticket update");
    });

    return () => {
      socket.off("ticket-updated");
      socket.off("notification");
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
    };
  }, [session?.user?.id]);

  async function loadEverything() {
    setLoading(true);
    setError("");
    try {
      const [sessionRes, ticketRes, usersRes, projectsRes, vendorsRes] = await Promise.all([
        fetch("/api/auth/session",    { cache: "no-store" }),
        fetch("/api/tickets",         { cache: "no-store" }),
        fetch("/api/users/list",      { credentials: "include", cache: "no-store" }),
        fetch("/api/projects",        { cache: "no-store" }),
        fetch("/api/users/vendors",   { cache: "no-store" }),
      ]);

      const [sessionData, ticketData, usersData, projectsData, vendorsData] = await Promise.all([
        sessionRes.json(), ticketRes.json(), usersRes.json(), projectsRes.json(), vendorsRes.json(),
      ]);

      if (!sessionRes.ok)  throw new Error(sessionData.error  || "Failed to load session");
      if (!ticketRes.ok)   throw new Error(ticketData.error   || "Failed to load tickets");
      if (!projectsRes.ok) throw new Error(projectsData.error || "Failed to load projects");

      setSession(sessionData);

      let fetchedTickets = (ticketData.tickets || []).map(normalizeTicket);
      try {
        const clientId = new URLSearchParams(window.location.search).get("clientId");
        if (clientId) {
          fetchedTickets = fetchedTickets.filter((t) => {
            const projClient  = t.project?.client;
            const createdById = t.createdBy?._id || t.createdBy;
            return (
              (typeof projClient === "string" && projClient === clientId) ||
              (projClient && String(projClient._id || projClient.id) === String(clientId)) ||
              String(createdById) === String(clientId)
            );
          });
        }
      } catch (_) { /* ignore */ }

      setTickets(fetchedTickets);
      setUsers((usersData.users     || []).filter((u) => ["employee", "client", "admin"].includes(u.role)));
      setEmployees((usersData.users || []).filter((u) => ["employee", "admin"].includes(u.role)));
      setVendors(vendorsData.vendors || []);
      setProjects(projectsData.projects || []);

      const accessible = projectsData.projects || [];
      setCreateForm((cur) => ({
        ...cur,
        project: accessible.some((p) => p._id === cur.project) ? cur.project : (accessible[0]?._id || ""),
      }));

      if (!selectedId && fetchedTickets.length) {
        setSelectedId(fetchedTickets[0]._id);
      }
    } catch (err) {
      setError(err.message || "Failed to load ticket workspace");
    } finally {
      setLoading(false);
    }
  }

  async function createTicket(e) {
    e.preventDefault();
    setActionLoading(true); setError(""); setNotice("");
    try {
      const res  = await fetch("/api/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(createForm) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create ticket");
      const next = normalizeTicket({
        ...data.ticket,
        project: data.ticket?.project || projects.find((p) => p._id === createForm.project) || createForm.project,
      });
      setTickets((cur) => [next, ...cur.filter((t) => t._id !== next._id)]);
      setSelectedId(next._id);
      setCreateForm((cur) => ({ title: "", description: "", priority: "medium", assignedTo: [], assignedVendor: [], project: cur.project }));
      setShowCreateTicket(false);
      setNotice("Ticket created successfully.");
    } catch (err) {
      setError(err.message || "Failed to create ticket");
    } finally {
      setActionLoading(false);
    }
  }

  async function updateTicket(payload) {
    if (!selectedTicket) return;
    setActionLoading(true); setError(""); setNotice("");
    try {
      const res  = await fetch(`/api/tickets/${selectedTicket._id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update ticket");
      const next = normalizeTicket(data.ticket);
      setTickets((cur) => cur.map((t) => (t._id === next._id ? next : t)));
      setSelectedId(next._id);
      setNotice("Ticket updated.");
      setReplyForm({ message: "", file: null });
    } catch (err) {
      setError(err.message || "Failed to update ticket");
    } finally {
      setActionLoading(false);
    }
  }

  async function sendReply(e) {
    e.preventDefault();
    if (!replyForm.message.trim() && !replyForm.file) return;
    setActionLoading(true); setError(""); setNotice("");
    try {
      let fileUrl = "";
      if (replyForm.file) {
        const fd = new FormData();
        fd.append("file", replyForm.file);
        const uploadRes  = await fetch("/api/upload", { method: "POST", body: fd });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) throw new Error(uploadData.error || "Failed to upload file");
        fileUrl = uploadData.url;
      }
      await updateTicket({ message: replyForm.message, file: fileUrl || undefined });
    } finally {
      setActionLoading(false);
    }
  }

  const role              = session?.user?.role || "client";
  const isAdmin           = role === "admin";
  const isEmployee        = role === "employee";
  const isClient          = role === "client";
  const isVendor          = role === "vendor";
  const canManageSelected = Boolean(selectedTicket) && (isAdmin || isEmployee || isVendor);

  return (
    /*
      KEY LAYOUT FIX:
      - Outer grid gets a fixed viewport height minus your navbar (~4rem adjust as needed)
      - Both columns are overflow-hidden flex columns
      - Only the scrollable regions inside use overflow-y-auto with flex-1 min-h-0
    */
    <div className="grid gap-4 xl:grid-cols-[0.38fr_0.62fr]" style={{ height: "calc(100vh - 5rem)" }}>

      {/* ══ LEFT: Ticket Queue ══ */}
      <section className={`${sectionCls} flex flex-col overflow-hidden`}>

        {/* Static header */}
        <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">Queue</p>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white">Tickets</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreateTicket(true)}
              className="rounded-lg border border-gray-200 dark:border-white/10 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
            >
              + Create
            </button>
            <button
              type="button"
              onClick={loadEverything}
              className="rounded-lg border border-gray-200 dark:border-white/10 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Scrollable ticket list */}
        <div className="flex-1 overflow-y-auto min-h-0 pr-0.5">
          {loading ? (
            <div className="rounded-xl border border-dashed border-gray-200 dark:border-white/10 p-8 text-center text-sm text-gray-400 dark:text-gray-600">
              Loading tickets…
            </div>
          ) : tickets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 dark:border-white/10 p-8 text-center text-sm text-gray-400 dark:text-gray-600">
              No tickets match your access level yet.
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((ticket) => {
                const priority = priorityStyles[ticket.priority] || priorityStyles.medium;
                const selected = ticket._id === selectedId;
                return (
                  <button
                    key={ticket._id}
                    type="button"
                    onClick={() => setSelectedId(ticket._id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-all
                      ${selected
                        ? "border-gray-400 dark:border-white/30 bg-gray-100 dark:bg-white/10 shadow-sm"
                        : "border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-900 hover:border-gray-300 dark:hover:border-white/20 hover:bg-gray-50 dark:hover:bg-white/5"
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-gray-900 dark:text-white">{ticket.title}</div>
                        <div className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{ticket.description}</div>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${priority.tone}`}>
                        {priority.label}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusStyles[ticket.status] || statusStyles.open}`}>
                        {ticket.status}
                      </span>
                      <span className="truncate max-w-[8rem]">{resolveProjectTitle(ticket.project, projects) !== "—" ? resolveProjectTitle(ticket.project, projects) : "No project"}</span>
                      <span className="truncate">By {formatUser(ticket.createdBy)}</span>
                      <span>→ {(ticket.assignedTo || []).length > 0 ? (ticket.assignedTo || []).map((u) => formatUser(u)).join(", ") : "Unassigned"}</span>
                      <span className="ml-auto">{ticket.messages?.length || 0} msg</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ══ RIGHT: Ticket Detail ══ */}
      <section className={`${sectionCls} flex flex-col overflow-hidden`}>
        {selectedTicket ? (
          /*
            THREE-ZONE LAYOUT inside the right panel:
              1. [shrink-0] Header + meta grid  → never scrolls
              2. [flex-1 overflow-y-auto min-h-0] Messages  → scrolls
              3. [shrink-0] Controls + reply form  → never scrolls, always visible
          */
          <>
            {/* ── Zone 1: Header (compact, static) ── */}
            <div className="shrink-0 border-b border-gray-100 dark:border-white/10 pb-3 mb-3">
              {/* Title row + badges inline */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold text-gray-900 dark:text-white">{selectedTicket.title}</h3>
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400 mt-0.5">{selectedTicket.description}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusStyles[selectedTicket.status] || statusStyles.open}`}>
                    {selectedTicket.status}
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${(priorityStyles[selectedTicket.priority] || priorityStyles.medium).tone}`}>
                    {(priorityStyles[selectedTicket.priority] || priorityStyles.medium).label}
                  </span>
                </div>
              </div>

              {/* Compact single-row meta strip */}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
                <span>
                  <span className="font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">Project </span>
                  <span className="text-gray-700 dark:text-gray-300">{resolveProjectTitle(selectedTicket.project, projects)}</span>
                </span>
                <span>
                  <span className="font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">By </span>
                  <span className="text-gray-700 dark:text-gray-300">{formatUser(selectedTicket.createdBy)}</span>
                </span>
                <span>
                  <span className="font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">Updated </span>
                  <span className="text-gray-700 dark:text-gray-300">{formatDate(selectedTicket.updatedAt)}</span>
                </span>
                <span>
                  <span className="font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">Assigned </span>
                  <span className="text-gray-700 dark:text-gray-300">
                    {(selectedTicket.assignedTo || []).length > 0
                      ? (selectedTicket.assignedTo || []).map((u) => formatUser(u)).join(", ")
                      : "Unassigned"}
                  </span>
                </span>
                {(selectedTicket.assignedVendor || []).length > 0 && (
                  <span>
                    <span className="font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">Vendors </span>
                    <span className="text-gray-700 dark:text-gray-300">
                      {(selectedTicket.assignedVendor || []).map((v) => formatUser(v)).join(", ")}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* ── Zone 2: Messages (scrollable) ── */}
            <div className="flex-1 overflow-y-auto min-h-0 space-y-3 pr-1 mb-4">
              {(selectedTicket.messages || []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-200 dark:border-white/10 p-6 text-center text-sm text-gray-400 dark:text-gray-600">
                  No messages yet. Add the first update or reply.
                </div>
              ) : (
                <>
                  {selectedTicket.messages.map((msg, index) => {
                    const isOwn = msg.sender?._id === session?.user?.id;
                    return (
                      <div
                        key={msg._id || index}
                        className={`max-w-[88%] rounded-xl border p-3.5
                          ${isOwn
                            ? "ml-auto border-gray-300 dark:border-white/20 bg-gray-100 dark:bg-white/10"
                            : "border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-800"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[11px] text-gray-400 dark:text-gray-500 mb-2">
                          <span className="font-semibold text-gray-600 dark:text-gray-300">{formatUser(msg.sender)}</span>
                          <span>{formatDate(msg.createdAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-gray-900 dark:text-white">{msg.text || "File attachment only"}</p>
                        {msg.file && (
                          <a
                            href={msg.file}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 dark:border-white/10 px-2.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 transition-colors"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                            </svg>
                            View attachment
                          </a>
                        )}
                      </div>
                    );
                  })}
                  {/* Scroll anchor */}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* ── Zone 3: Controls + Reply form (compact static footer) ── */}
            <div className="shrink-0 border-t border-gray-100 dark:border-white/10 pt-3 space-y-2">
              {/* Ticket management controls — all in one row */}
              {canManageSelected && (
                <div className="flex flex-wrap items-end gap-2">
                  <select
                    className="h-8 rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 px-2 text-xs text-gray-900 dark:text-white outline-none focus:border-gray-400 dark:focus:border-white/30 transition-all"
                    value={ticketForm.status}
                    onChange={(e) => setTicketForm((c) => ({ ...c, status: e.target.value }))}
                  >
                    <option value="open" className="text-black">Open</option>
                    <option value="in-progress" className="text-black">In progress</option>
                    <option value="closed" className="text-black">Closed</option>
                  </select>

                  <select
                    className="h-8 rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 px-2 text-xs text-gray-900 dark:text-white outline-none focus:border-gray-400 dark:focus:border-white/30 transition-all"
                    value={ticketForm.priority}
                    onChange={(e) => setTicketForm((c) => ({ ...c, priority: e.target.value }))}
                  >
                    <option value="low" className="text-black">🟢 Low</option>
                    <option value="medium" className="text-black">🟡 Medium</option>
                    <option value="high" className="text-black">🔴 High</option>
                  </select>

                  {!isVendor && (
                    <div className="flex-1 min-w-[10rem]">
                      <CheckboxDropdown
                        label=""
                        options={users.filter((u) => ["admin", "employee"].includes(u.role))}
                        value={ticketForm.assignedTo || []}
                        onChange={(val) => setTicketForm((c) => ({ ...c, assignedTo: val }))}
                        emptyLabel="No employees"
                      />
                    </div>
                  )}

                  {!isVendor && (
                    <div className="flex-1 min-w-[10rem]">
                      <CheckboxDropdown
                        label=""
                        options={vendors}
                        value={ticketForm.assignedVendor || []}
                        onChange={(val) => setTicketForm((c) => ({ ...c, assignedVendor: val }))}
                        emptyLabel="No vendors"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => updateTicket(ticketForm)}
                    disabled={actionLoading}
                    className="h-8 px-3 rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              )}

              {/* Reply form */}
              <form onSubmit={sendReply} className="space-y-2">
                <textarea
                  className={`${textareaCls} min-h-[3rem] max-h-[6rem]`}
                  placeholder={isClientOrEmployee(role) ? "Write an update…" : "Add a note or reply…"}
                  value={replyForm.message}
                  onChange={(e) => setReplyForm((c) => ({ ...c, message: e.target.value }))}
                />

                <div className="flex items-center gap-2">
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 px-3 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                    </svg>
                    Attach
                    <input className="hidden" type="file" onChange={(e) => setReplyForm((c) => ({ ...c, file: e.target.files?.[0] || null }))} />
                  </label>

                  {replyForm.file && (
                    <span className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-[7rem]">{replyForm.file.name}</span>
                  )}

                  <button
                    type="submit"
                    disabled={actionLoading || (!replyForm.message.trim() && !replyForm.file)}
                    className="ml-auto h-8 px-4 rounded-lg bg-gray-900 text-white dark:bg-white dark:text-black text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {actionLoading ? "Sending…" : "Send message"}
                  </button>
                </div>
              </form>
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-gray-200 dark:border-white/10 p-8 text-center text-sm text-gray-400 dark:text-gray-600">
            Select a ticket to inspect details, change ownership, and track progress.
          </div>
        )}
      </section>

      {/* ══ Create Ticket Modal ══ */}
      {showCreateTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-8">
          <button
            type="button"
            aria-label="Close"
            onClick={() => setShowCreateTicket(false)}
            className="absolute inset-0 h-full w-full cursor-pointer"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative w-full max-w-2xl rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0b0f14] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">Ticket system</p>
                <h2 className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">Support workspace</h2>
                <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">{roleNotes[role]}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateTicket(false)}
                className="shrink-0 rounded-lg border border-gray-200 dark:border-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
              >
                Close
              </button>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-3">
              {[
                { label: "Open",          val: tickets.filter((t) => t.status === "open").length },
                { label: "In Progress",   val: tickets.filter((t) => t.status === "in-progress").length },
                { label: "Closed",        val: tickets.filter((t) => t.status === "closed").length },
                { label: "High Priority", val: tickets.filter((t) => t.priority === "high").length },
              ].map(({ label, val }) => (
                <div key={label} className="rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 p-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">{label}</div>
                  <div className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{val}</div>
                </div>
              ))}
            </div>

            <CreateTicketForm
              forClient={isClient}
              actionLoading={actionLoading}
              createForm={createForm}
              projects={projects}
              isAdmin={isAdmin}
              isEmployee={isEmployee}
              isVendor={isVendor}
              onSubmit={createTicket}
              onChange={setCreateForm}
              employees={employees}
              vendors={vendors}
            />
          </div>
        </div>
      )}

      {/* ══ Toast ══ */}
      {(error || notice) && (
        <div className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur-sm
          ${error
            ? "border-red-200 dark:border-red-800/50 bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-400"
            : "border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-900 text-gray-700 dark:text-gray-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {error ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            )}
            {error || notice}
          </div>
        </div>
      )}
    </div>
  );
}