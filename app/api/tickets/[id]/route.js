import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { connectToDatabase } from "@/lib/mongodb";
import Ticket from "@/lib/models/Ticket";
import User from "@/lib/models/User";
import { sendTicketEmail } from "@/lib/email/sendTicketEmail";
import { emitToUsers } from "@/lib/socket/server";
import notificationService from "@/lib/notifications/notification-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toId(value) {
  return value ? value.toString() : null;
}

async function loadTicket(ticketId) {
  return Ticket.findById(ticketId)
    .populate("createdBy", "name email role")
    .populate("assignedTo", "name email role")
    .populate({ path: "assignedVendor", select: "name email role", strictPopulate: false })
    .populate("project", "title client assignedEmployees")
    .populate("messages.sender", "name email role");
}

export async function PUT(req, { params }) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const { message, file, status, priority, assignedTo, assignedVendor } = await req.json();

    const ticket = await Ticket.findById(params.id);

    if (!ticket) {
      return Response.json({ error: "Ticket not found" }, { status: 404 });
    }

    const currentUserId = toId(session.user.id);
    const createdById = toId(ticket.createdBy);
    const assignedToIds = (ticket.assignedTo || []).map((u) => toId(u._id || u));
    const assignedVendorIds = (ticket.assignedVendor || []).map((u) => toId(u._id || u));
    const isAdmin = session.user.role === "admin";
    const isEmployee = session.user.role === "employee";
    const isClient = session.user.role === "client";
    const isOwner = createdById === currentUserId;
    const isAssignee = assignedToIds.includes(currentUserId);
    const isVendorAssignee = assignedVendorIds.includes(currentUserId);

    const canAccessTicket =
      isAdmin ||
      (isClient && isOwner) ||
      (isEmployee && isAssignee) ||
      (session.user.role === "vendor" && (isVendorAssignee || isOwner || assignedToIds.length === 0));

    if (!canAccessTicket) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    // =========================
    // ADD MESSAGE
    // =========================
    let newMessage = null;

    if (message || file) {
      newMessage = {
        sender: session.user.id,
        text: message,
        file,
      };

      ticket.messages.push(newMessage);

      if (ticket.status === "closed" && (isClient || isEmployee)) {
        ticket.status = "open";
      } else if ((isEmployee || isAdmin) && ticket.status === "open") {
        ticket.status = "in-progress";
      }
    }

    // =========================
    // UPDATE FIELDS
    // =========================
    const canAssign =
      isAdmin ||
      (isEmployee && ["Manager", "Customer Agent"].includes(session.user.employeeRole));

    if (isAdmin || (isEmployee && isAssignee)) {
      if (["open", "in-progress", "closed"].includes(status)) {
        ticket.status = status;
      }

      if (isAdmin && ["low", "medium", "high"].includes(priority)) {
        ticket.priority = priority;
      }

      // ── Assign employees (admin, Manager, Customer Agent) ──
      if (canAssign && assignedTo !== undefined) {
        if (assignedTo === null || assignedTo === "" || (Array.isArray(assignedTo) && assignedTo.length === 0)) {
          ticket.assignedTo = [];
        } else if (Array.isArray(assignedTo)) {
          const assignees = await User.find({ _id: { $in: assignedTo }, role: { $in: ["employee", "admin"] } }).select("_id");
          ticket.assignedTo = assignees.map((u) => u._id);
        }
      }

      // ── Assign vendors (admin, Manager, Customer Agent) ──
      if (canAssign && assignedVendor !== undefined) {
        if (assignedVendor === null || assignedVendor === "" || (Array.isArray(assignedVendor) && assignedVendor.length === 0)) {
          ticket.assignedVendor = [];
        } else if (Array.isArray(assignedVendor)) {
          const vendorUsers = await User.find({ _id: { $in: assignedVendor }, role: "vendor" }).select("_id");
          ticket.assignedVendor = vendorUsers.map((u) => u._id);
        }
      }

      // Employee self-assign if not assigned yet
      if (
        isEmployee &&
        !canAssign &&
        ticket.assignedTo.length === 0
      ) {
        ticket.assignedTo = [currentUserId];
        ticket.status = "in-progress";
      }
    } else if (assignedTo !== undefined || status || priority) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    await ticket.save();

    const updatedTicket = await loadTicket(ticket._id);
    const updatedTicketId = updatedTicket._id?.toString?.() || updatedTicket._id;

    const recipientSet = new Set();

    const updatedCreatedById = updatedTicket.createdBy?._id?.toString?.() || updatedTicket.createdBy?.toString?.();
    const assignedUserIds = (updatedTicket.assignedTo || []).map((u) => u._id?.toString?.() || u.toString?.());
    const updatedAssignedVendorIds = (updatedTicket.assignedVendor || []).map((u) => u._id?.toString?.() || u.toString?.());

    if (updatedCreatedById) recipientSet.add(updatedCreatedById);
    for (const id of assignedUserIds) {
      if (id) recipientSet.add(id);
    }
    for (const id of updatedAssignedVendorIds) {
      if (id) recipientSet.add(id);
    }

    if (assignedUserIds.length === 0 && session.user.role === "client") {
      const admins = await User.find({ role: "admin" }).select("_id");
      for (const admin of admins) {
        const adminId = admin._id?.toString?.();
        if (adminId) recipientSet.add(adminId);
      }
    }

    if (recipientSet.size) {
      const recipients = Array.from(recipientSet);

      emitToUsers(recipients, "ticket-updated", {
        ticket: updatedTicket,
        ticketId: updatedTicketId,
        changeType: newMessage ? "message" : "status",
      });

      await notificationService.createAndEmitNotification({
        userIds: recipients,
        type: "ticket",
        title: newMessage ? "New ticket message" : "Ticket updated",
        message: newMessage ? "New ticket message" : "Ticket updated",
        text: newMessage ? "New ticket message" : "Ticket updated",
        source: "ticket",
        payload: { ticketId: updatedTicketId },
      });
    }

    // =========================
    // EMAIL NOTIFICATION
    // =========================
    try {
      if (newMessage) {
        const sender = await User.findById(session.user.id);

        let receiverIds = [];

        // 🎯 decide receivers
        if (session.user.role === "client") {
          receiverIds = (ticket.assignedTo || []).map((u) => u._id || u);
          if (receiverIds.length === 0) {
            const adminUser = await User.findOne({ role: "admin" });
            if (adminUser) receiverIds = [adminUser._id];
          }
        } else {
          receiverIds = [ticket.createdBy];
        }

        for (const receiverId of receiverIds) {
          if (!receiverId) continue;
          const receiver = await User.findById(receiverId);

          // ❗ prevent sending email to self
          if (receiver && receiver.email !== sender.email) {
            await sendTicketEmail({
              to: receiver.email,
              subject: `Ticket Update: ${ticket.title}`,
              html: `
                <div style="font-family:Arial;padding:10px">
                  <h2>Ticket Updated</h2>

                  <p><b>Ticket:</b> ${ticket.title}</p>
                  <p><b>From:</b> ${sender.name}</p>

                  <p><b>Message:</b></p>
                  <blockquote style="background:#f5f5f5;padding:10px;border-left:4px solid #0ebac7">
                    ${message || "File attached"}
                  </blockquote>

                  ${
                    file
                      ? `<p><a href="${process.env.NEXTAUTH_URL}${file}">📎 View Attachment</a></p>`
                      : ""
                  }

                  <hr/>
                  <p style="font-size:12px;color:#777">
                    Login to reply to this ticket.
                  </p>
                </div>
              `,
            });
          }
        }
      }
    } catch (err) {
      console.error("Ticket email error:", err);
    }

    return Response.json({ ticket: updatedTicket });

  } catch (err) {
    console.error("Ticket update error:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}