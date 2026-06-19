"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/* ── Reusable checkbox dropdown ── */
function CheckboxDropdown({ label, options, value = [], onChange, emptyLabel = "No options available" }) {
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
    <div className="relative" ref={ref}>
      <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-11 w-full items-center justify-between rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition focus:border-gray-400 dark:border-white/10 dark:bg-zinc-950/40 dark:text-white"
      >
        <span className={value.length === 0 ? "text-gray-400" : ""}>
          {value.length === 0 ? "Select..." : `${value.length} selected`}
        </span>
        <svg className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {value.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {selectedLabels.map((name, i) => (
            <span key={i} className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:border-white/10 dark:bg-zinc-800 dark:text-gray-300">
              {name}
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg dark:border-white/10 dark:bg-zinc-900">
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400">{emptyLabel}</div>
          ) : (
            options.map((opt) => {
              const checked = value.includes(opt._id);
              return (
                <label
                  key={opt._id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition hover:bg-gray-100 dark:hover:bg-white/5 ${checked ? "bg-gray-50 dark:bg-white/10" : ""}`}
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

function formatDate(value) {
  if (!value) return "-";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function badgeClasses(type, value) {
  const normalized = String(value || "").toLowerCase();

  if (type === "priority") {
    if (normalized === "high") return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-200";
    if (normalized === "medium") return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-200";
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200";
  }

  if (normalized === "in-progress") return "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-200";
  if (normalized === "closed") return "border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-200";
  return "border-gray-400/30 bg-gray-400/10 text-gray-700 dark:text-gray-200";
}

function serializeTicket(ticket) {
  return {
    _id: ticket._id?.toString?.() ?? ticket._id,
    project: ticket.project || null,
    createdBy: ticket.createdBy || null,
    assignedTo: ticket.assignedTo || [],
    assignedVendor: ticket.assignedVendor || [],
    messages: Array.isArray(ticket.messages) ? ticket.messages : [],
  };
}

export default function ClientTicketWorkspace({ initialTickets = [], initialProjects = [], sessionUser }) {
  const [tickets, setTickets] = useState(() => initialTickets.map(serializeTicket));
  const [projects, setProjects] = useState(() => initialProjects);
  const [selectedTicketId, setSelectedTicketId] = useState(() => initialTickets[0]?._id ? String(initialTickets[0]._id) : "");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [messageSending, setMessageSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(true);
  const [createForm, setCreateForm] = useState({
    title: "",
    description: "",
    priority: "medium",
    project: initialProjects[0]?._id ? String(initialProjects[0]._id) : "",
    assignedTo: [],
    assignedVendor: [],
  });
  const [employees, setEmployees] = useState([]);
  const [vendors, setVendors] = useState([]);
  const userCanAssign =
    sessionUser?.role === "admin" ||
    (sessionUser?.role === "employee" && ["Manager", "Customer Agent"].includes(sessionUser?.employeeRole));
  const [replyText, setReplyText] = useState("");

  useEffect(() => {
    setTickets(initialTickets.map(serializeTicket));
  }, [initialTickets]);

  useEffect(() => {
    setProjects(initialProjects);
    setCreateForm((current) => ({
      ...current,
      project: current.project || (initialProjects[0]?._id ? String(initialProjects[0]._id) : ""),
    }));
    // load employee & vendor options for assignment (only if user can assign)
    if (userCanAssign) {
      (async () => {
        try {
          const [empRes, venRes] = await Promise.all([
            fetch("/api/users/list", { credentials: "include" }),
            fetch("/api/users/vendors"),
          ]);
          if (empRes.ok) {
            const data = await empRes.json();
            setEmployees((data.users || []).filter((u) => ["employee", "admin"].includes(u.role)));
          }
          if (venRes.ok) {
            const data = await venRes.json();
            setVendors(data.vendors || []);
          }
        } catch (e) {
          // ignore
        }
      })();
    }
  }, [initialProjects]);

  useEffect(() => {
    if (!selectedTicketId && tickets[0]?._id) {
      setSelectedTicketId(String(tickets[0]._id));
    }
  }, [selectedTicketId, tickets]);

  const selectedTicket = useMemo(
    () => tickets.find((ticket) => String(ticket._id) === String(selectedTicketId)) || null,
    [tickets, selectedTicketId]
  );

  const ticketCounts = useMemo(() => ({
    total: tickets.length,
    open: tickets.filter((ticket) => ticket.status === "open").length,
    active: tickets.filter((ticket) => ticket.status === "in-progress").length,
    closed: tickets.filter((ticket) => ticket.status === "closed").length,
  }), [tickets]);

  async function refreshTickets(nextSelectedId = selectedTicketId) {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/tickets", { cache: "no-store" });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to load tickets");
      }

      const nextTickets = (data.tickets || []).map(serializeTicket);
      setTickets(nextTickets);

      if (nextSelectedId && nextTickets.some((ticket) => String(ticket._id) === String(nextSelectedId))) {
        setSelectedTicketId(String(nextSelectedId));
      } else if (nextTickets[0]?._id) {
        setSelectedTicketId(String(nextTickets[0]._id));
      } else {
        setSelectedTicketId("");
      }
    } catch (loadError) {
      setError(loadError.message || "Failed to refresh tickets");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateTicket(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to create ticket");
      }

      const nextTicket = serializeTicket(data.ticket);
      setTickets((current) => [nextTicket, ...current.filter((ticket) => String(ticket._id) !== String(nextTicket._id))]);
      setSelectedTicketId(String(nextTicket._id));
      setCreateForm((current) => ({
        ...current,
        title: "",
        description: "",
      }));
      setNotice("Ticket created successfully.");
      setCreateOpen(false);
    } catch (createError) {
      setError(createError.message || "Failed to create ticket");
    } finally {
      setSaving(false);
    }
  }

  async function handleSendReply(event) {
    event.preventDefault();

    if (!selectedTicket || !replyText.trim()) return;

    setMessageSending(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`/api/tickets/${selectedTicket._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: replyText.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to send message");
      }

      const nextTicket = serializeTicket(data.ticket);
      setTickets((current) => current.map((ticket) => (String(ticket._id) === String(nextTicket._id) ? nextTicket : ticket)));
      setSelectedTicketId(String(nextTicket._id));
      setReplyText("");
      setNotice("Reply sent.");
    } catch (replyError) {
      setError(replyError.message || "Failed to send message");
    } finally {
      setMessageSending(false);
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">Support Tickets</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Create a ticket for one of your projects and continue the conversation here.
        </p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">
          {notice}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-4">
        {[
          { label: "Total", value: ticketCounts.total },
          { label: "Open", value: ticketCounts.open },
          { label: "In Progress", value: ticketCounts.active },
          { label: "Closed", value: ticketCounts.closed },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500 dark:text-gray-400">{item.label}</p>
            <p className="mt-2 text-3xl font-semibold text-gray-900 dark:text-white">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[390px_minmax(0,1fr)]">
        <aside className="space-y-6">
          <section className="rounded-3xl border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Create Ticket</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">Raise an issue for an accessible project.</p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen((current) => !current)}
                className="rounded-full border border-gray-300 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-gray-700 transition hover:bg-gray-100 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/5"
              >
                {createOpen ? "Hide" : "Show"}
              </button>
            </div>

            {createOpen ? (
              <form onSubmit={handleCreateTicket} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Project</label>
                  <select
                    value={createForm.project}
                    onChange={(event) => setCreateForm((current) => ({ ...current, project: event.target.value }))}
                    className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition focus:border-gray-400 dark:border-white/10 dark:bg-zinc-950/40 dark:text-white"
                    required
                  >
                    <option value="">Select a project</option>
                    {projects.map((project) => (
                      <option key={project._id} value={project._id}>
                        {project.title}
                      </option>
                    ))}
                  </select>
                </div>

                {userCanAssign ? (
                  <>
                    <CheckboxDropdown
                      label="Assign employees (optional)"
                      options={employees}
                      value={createForm.assignedTo || []}
                      onChange={(val) => setCreateForm((c) => ({ ...c, assignedTo: val }))}
                      emptyLabel="No employees available"
                    />
                    <CheckboxDropdown
                      label="Assign vendors (optional)"
                      options={vendors}
                      value={createForm.assignedVendor || []}
                      onChange={(val) => setCreateForm((c) => ({ ...c, assignedVendor: val }))}
                      emptyLabel="No vendors available"
                    />
                  </>
                ) : null}

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Title</label>
                  <input
                    value={createForm.title}
                    onChange={(event) => setCreateForm((current) => ({ ...current, title: event.target.value }))}
                    className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-gray-400 dark:border-white/10 dark:bg-zinc-950/40 dark:text-white"
                    placeholder="Short issue title"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Description</label>
                  <textarea
                    value={createForm.description}
                    onChange={(event) => setCreateForm((current) => ({ ...current, description: event.target.value }))}
                    className="min-h-32 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-gray-400 dark:border-white/10 dark:bg-zinc-950/40 dark:text-white"
                    placeholder="Describe what happened and what you need."
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Priority</label>
                  <select
                    value={createForm.priority}
                    onChange={(event) => setCreateForm((current) => ({ ...current, priority: event.target.value }))}
                    className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 outline-none transition focus:border-gray-400 dark:border-white/10 dark:bg-zinc-950/40 dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={saving || !projects.length}
                  className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-gray-900 px-4 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
                >
                  {saving ? "Creating..." : "Create Ticket"}
                </button>
              </form>
            ) : null}
          </section>

          <section className="rounded-3xl border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">My Tickets</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">Select a ticket to view the conversation.</p>
              </div>
              <button
                type="button"
                onClick={() => refreshTickets()}
                className="rounded-full border border-gray-300 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-gray-700 transition hover:bg-gray-100 dark:border-white/10 dark:text-gray-200 dark:hover:bg-white/5"
              >
                Refresh
              </button>
            </div>

            <div className="space-y-3">
              {loading ? (
                <div className="rounded-2xl border border-dashed border-gray-300 px-4 py-8 text-sm text-gray-500 dark:border-white/10 dark:text-gray-400">
                  Loading tickets...
                </div>
              ) : tickets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 px-4 py-8 text-sm text-gray-500 dark:border-white/10 dark:text-gray-400">
                  No tickets yet. Create your first ticket above.
                </div>
              ) : (
                tickets.map((ticket) => {
                  const isSelected = String(ticket._id) === String(selectedTicketId);

                  return (
                    <button
                      key={ticket._id}
                      type="button"
                      onClick={() => setSelectedTicketId(String(ticket._id))}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        isSelected
                          ? "border-gray-900 bg-gray-50 dark:border-white dark:bg-white/10"
                          : "border-gray-200 bg-white hover:border-gray-300 dark:border-white/10 dark:bg-zinc-950/20 dark:hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-gray-900 dark:text-white">{ticket.title}</div>
                          <div className="mt-1 line-clamp-2 text-xs text-gray-500 dark:text-gray-400">
                            {ticket.description || "No description provided."}
                          </div>
                        </div>
                        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] ${badgeClasses("priority", ticket.priority)}`}>
                          {ticket.priority}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
                        <span className={`rounded-full border px-2 py-1 uppercase tracking-[0.18em] ${badgeClasses("status", ticket.status)}`}>
                          {ticket.status}
                        </span>
                        <span>{ticket.messages?.length || 0} messages</span>
                        <span>{ticket.project?.title || "No project"}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </aside>

        <section className="rounded-3xl border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 p-5 shadow-sm">
          {selectedTicket ? (
            <div className="flex h-full flex-col gap-5">
              <div className="border-b border-gray-200 pb-4 dark:border-white/10">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-500 dark:text-gray-400">Selected ticket</p>
                    <h2 className="mt-2 text-2xl font-semibold text-gray-900 dark:text-white">{selectedTicket.title}</h2>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600 dark:text-gray-300">
                      {selectedTicket.description || "No description provided."}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2 text-xs uppercase tracking-[0.18em]">
                    <span className={`rounded-full border px-3 py-1 ${badgeClasses("priority", selectedTicket.priority)}`}>
                      {selectedTicket.priority}
                    </span>
                    <span className={`rounded-full border px-3 py-1 ${badgeClasses("status", selectedTicket.status)}`}>
                      {selectedTicket.status}
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-white/10 dark:bg-zinc-950/30">
                    <p className="text-xs uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Project</p>
                    <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">{selectedTicket.project?.title || "-"}</p>
                  </div>
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-white/10 dark:bg-zinc-950/30">
                    <p className="text-xs uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Messages</p>
                    <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">{selectedTicket.messages?.length || 0}</p>
                  </div>
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-white/10 dark:bg-zinc-950/30">
                    <p className="text-xs uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Updated</p>
                    <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">{formatDate(selectedTicket.updatedAt)}</p>
                  </div>
                </div>
                {selectedTicket.assignedTo && selectedTicket.assignedTo.length > 0 ? (
                  <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-white/10 dark:bg-zinc-950/30">
                    <p className="text-xs uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Assigned Employees</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {(Array.isArray(selectedTicket.assignedTo) ? selectedTicket.assignedTo : [selectedTicket.assignedTo]).map((assignee, i) => (
                        <span key={i} className="rounded-full border border-gray-300 bg-white px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:border-white/20 dark:bg-zinc-800 dark:text-gray-300">
                          {assignee?.name || assignee?.email || 'Unknown'}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {selectedTicket.assignedVendor && (Array.isArray(selectedTicket.assignedVendor) ? selectedTicket.assignedVendor.length > 0 : selectedTicket.assignedVendor) ? (
                  <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 p-3 dark:border-white/10 dark:bg-zinc-950/30">
                    <p className="text-xs uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Assigned Vendors</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {(Array.isArray(selectedTicket.assignedVendor) ? selectedTicket.assignedVendor : [selectedTicket.assignedVendor]).map((vendor, i) => (
                        <span key={i} className="rounded-full border border-gray-300 bg-white px-2.5 py-0.5 text-xs font-medium text-gray-700 dark:border-white/20 dark:bg-zinc-800 dark:text-gray-300">
                          {vendor?.name || vendor?.email || 'Unknown'}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex-1 space-y-3 rounded-3xl border border-gray-200 bg-gray-50 p-4 dark:border-white/10 dark:bg-zinc-950/30">
                <div className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-500 dark:text-gray-400">Ticket Chat</div>

                <div className="space-y-3">
                  {selectedTicket.messages?.length ? (
                    selectedTicket.messages.map((message, index) => {
                      const isMe = String(message.sender?._id || message.sender || "") === String(sessionUser?.id || "");

                      return (
                        <div
                          key={message._id || `${selectedTicket._id}-message-${index}`}
                          className={`max-w-3xl rounded-2xl border p-4 ${
                            isMe
                              ? "ml-auto border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900"
                              : "border-gray-200 bg-white text-gray-900 dark:border-white/10 dark:bg-zinc-950/50 dark:text-white"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-xs opacity-80">
                            <span>{message.sender?.name || message.sender?.email || "Support"}</span>
                            <span>{formatDate(message.createdAt)}</span>
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{message.text || "File attached."}</p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-2xl border border-dashed border-gray-300 p-6 text-sm text-gray-500 dark:border-white/10 dark:text-gray-400">
                      No replies yet. Start the conversation below.
                    </div>
                  )}
                </div>
              </div>

              <form onSubmit={handleSendReply} className="space-y-3 border-t border-gray-200 pt-4 dark:border-white/10">
                <label className="block text-xs font-semibold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400">Reply</label>
                <textarea
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  className="min-h-28 w-full rounded-2xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-gray-400 dark:border-white/10 dark:bg-zinc-950/40 dark:text-white"
                  placeholder="Write a message to the support team..."
                />

                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Replies are posted to the existing ticket thread.
                  </p>
                  <button
                    type="submit"
                    disabled={messageSending || !replyText.trim()}
                    className="inline-flex h-11 items-center justify-center rounded-xl bg-gray-900 px-4 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
                  >
                    {messageSending ? "Sending..." : "Send Reply"}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="flex h-full min-h-130 items-center justify-center rounded-3xl border border-dashed border-gray-300 text-center text-sm text-gray-500 dark:border-white/10 dark:text-gray-400">
              Select a ticket or create a new one to start chatting.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}