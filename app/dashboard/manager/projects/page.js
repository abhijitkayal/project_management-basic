import { redirect } from "next/navigation"
import { requireRole } from "@/lib/auth"
import { connectToDatabase } from "@/lib/mongodb"
import User from "@/lib/models/User"
import ProjectManagementWorkspace from "@/components/projects/ProjectManagementWorkspace"

export const dynamic = "force-dynamic"

export default async function ManagerProjectsPage() {
  const session = await requireRole("employee")

  if (session.user.employeeRole !== "Manager") {
    redirect("/dashboard")
  }

  await connectToDatabase()

  const [admins, directReports] = await Promise.all([
    User.find({ role: "admin" }, { passwordHash: 0 }).sort({ name: 1 }).lean(),
    User.find({ role: "employee", managerId: session.user.id }, { passwordHash: 0 }).sort({ name: 1 }).lean(),
  ])

  // Also include clients and vendors so the project create/edit form can
  // present those as selectable options for managers.
  const [clients, vendors] = await Promise.all([
    User.find({ role: "client" }, { passwordHash: 0 }).sort({ name: 1 }).lean(),
    User.find({ role: "vendor" }, { passwordHash: 0 }).sort({ name: 1 }).lean(),
  ])

  // Merge lists and deduplicate by _id to avoid duplicates, then sort by name
  const allUsers = [...admins, ...directReports, ...clients, ...vendors]
  const uniqueMap = new Map()
  for (const u of allUsers) {
    uniqueMap.set(String(u._id), u)
  }
  const users = Array.from(uniqueMap.values()).sort((a, b) => (a.name || "").localeCompare(b.name || ""))
  const serializableUsers = JSON.parse(JSON.stringify(users))

  return (
    <ProjectManagementWorkspace
      role="manager"
      sessionUserId={session.user.id}
      users={serializableUsers}
      canEditTasks
    />
  )
}