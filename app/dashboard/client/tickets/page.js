import { requireRole } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import Ticket from "@/lib/models/Ticket";
import Project from "@/lib/models/Project";
import { buildProjectVisibilityQuery } from "@/lib/project-utils";
import ClientTicketWorkspace from "@/components/tickets/ClientTicketWorkspace";

export const dynamic = "force-dynamic";

function serializeId(value) {
  if (!value) return value;
  if (typeof value === "string") return value;
  if (typeof value.toString === "function") return value.toString();
  return value;
}

function serializeUser(user) {
  if (!user) return null;

  return {
    _id: serializeId(user._id || user.id || user),
    name: user.name || null,
    email: user.email || null,
    role: user.role || null,
  };
}

function serializeProject(project) {
  if (!project) return null;

  return {
    _id: serializeId(project._id || project.id || project),
    title: project.title || "Untitled project",
  };
}

function serializeMessage(message) {
  if (!message) return null;

  return {
    _id: serializeId(message._id || message.id),
    sender: serializeUser(message.sender),
    text: message.text || "",
    file: message.file || "",
    createdAt: message.createdAt ? new Date(message.createdAt).toISOString() : null,
  };
}

function serializeTicket(ticket) {
  return {
    _id: serializeId(ticket._id),
    title: ticket.title || "Untitled ticket",
    description: ticket.description || "",
    priority: ticket.priority || "medium",
    status: ticket.status || "open",
    createdBy: serializeUser(ticket.createdBy),
    assignedTo: (ticket.assignedTo || []).map(serializeUser).filter(Boolean),
    assignedVendor: (ticket.assignedVendor || []).map(serializeUser).filter(Boolean),
    project: serializeProject(ticket.project),
    messages: (ticket.messages || []).map(serializeMessage),
    createdAt: ticket.createdAt ? new Date(ticket.createdAt).toISOString() : null,
    updatedAt: ticket.updatedAt ? new Date(ticket.updatedAt).toISOString() : null,
  };
}

export default async function ClientTicketsPage() {
  const session = await requireRole("client");

  await connectToDatabase();

  const projectQuery = buildProjectVisibilityQuery(session.user) || {};

  const [tickets, projects] = await Promise.all([
    Ticket.find({ createdBy: session.user.id })
    .sort({ updatedAt: -1, createdAt: -1 })
    .populate("createdBy", "name email role")
    .populate("assignedTo", "name email role")
    .populate("project", "title")
    .lean(),
    Project.find({ ...projectQuery })
      .sort({ updatedAt: -1, createdAt: -1 })
      .populate("client", "name email role")
      .populate("assignedEmployees", "name email role")
      .populate("createdBy", "name email role")
      .populate("updatedBy", "name email role")
      .lean(),
  ]);

  const serializableTickets = tickets.map(serializeTicket);
  const serializableProjects = projects.map((project) => ({
    _id: serializeId(project._id),
    title: project.title || "Untitled project",
  }));

  return (
    <ClientTicketWorkspace
      initialTickets={serializableTickets}
      initialProjects={serializableProjects}
      sessionUser={session.user}
    />
  );
}