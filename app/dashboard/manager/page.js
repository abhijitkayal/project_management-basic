import { requireRole } from "@/lib/auth"
import { redirect } from "next/navigation"
import { connectToDatabase } from "@/lib/mongodb"
import User from "@/lib/models/User"
import Project from "@/lib/models/Project"
import EmployeeDashboardPanel from "@/components/projects/EmployeeDashboardPanel"
import { buildProjectVisibilityQuery } from "@/lib/project-utils"

export const dynamic = "force-dynamic"

export default async function ManagerDashboardPage() {
  const session = await requireRole("employee")

  await connectToDatabase()

  const currentEmployee = await User.findById(session.user.id).select("employeeRole name email role").lean()
  if (!currentEmployee || currentEmployee.employeeRole !== "Manager") {
    redirect("/dashboard")
  }

  const query = buildProjectVisibilityQuery(session.user) || {}

  const projects = await Project.find(query)
    .sort({ deadline: 1, updatedAt: -1 })
    .populate("client", "name email role")
    .populate("assignedEmployees", "name email role")
    .populate("createdBy", "name email role")
    .populate("updatedBy", "name email role")
    .lean()

  const directReports = (await User.find({ role: "employee", managerId: session.user.id })
    .select("name email role employeeRole jobLocation isActive createdAt")
    .sort({ createdAt: -1 })
    .lean()).map((user) => ({
    _id: String(user._id),
    name: user.name || null,
    email: user.email || null,
    role: user.role || null,
    employeeRole: user.employeeRole || null,
    jobLocation: user.jobLocation || null,
    isActive: user.isActive !== false,
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
  }))

  function serializeId(value) {
    try {
      if (!value) return value
      if (typeof value === "string") return value
      if (typeof value.toString === "function") return value.toString()
      return value
    } catch {
      return value
    }
  }

  function serializeUser(user) {
    if (!user) return null
    return {
      _id: serializeId(user._id || user.id || user),
      name: user.name || null,
      email: user.email || null,
      role: user.role || null,
    }
  }

  function serializeTask(task) {
    if (!task) return null
    return {
      _id: serializeId(task._id || task.id),
      title: task.title,
      description: task.description || "",
      isDone: Boolean(task.isDone),
      doneBy: serializeId(task.doneBy),
      doneAt: task.doneAt ? new Date(task.doneAt).toISOString() : null,
      subtasks: (task.subtasks || []).map((s) => ({
        _id: serializeId(s._id || s.id),
        title: s.title,
        isDone: Boolean(s.isDone),
        doneBy: serializeId(s.doneBy),
        doneAt: s.doneAt ? new Date(s.doneAt).toISOString() : null,
      })),
    }
  }

  function serializeProject(project) {
    if (!project) return project
    return {
      ...project,
      _id: serializeId(project._id),
      title: project.title,
      description: project.description || "",
      client: typeof project.client === "object" ? serializeUser(project.client) : serializeId(project.client),
      assignedVendor: typeof project.assignedVendor === "object" ? serializeUser(project.assignedVendor) : serializeId(project.assignedVendor),
      assignedEmployees: (project.assignedEmployees || []).map((employee) =>
        typeof employee === "object" ? serializeUser(employee) : serializeId(employee)
      ),
      tags: project.tags || [],
      startDate: project.startDate ? new Date(project.startDate).toISOString() : null,
      deadline: project.deadline ? new Date(project.deadline).toISOString() : null,
      priority: project.priority,
      status: project.status,
      progress: project.progress || 0,
      tasks: (project.tasks || []).map(serializeTask),
      createdBy: typeof project.createdBy === "object" ? serializeUser(project.createdBy) : serializeId(project.createdBy),
      updatedBy: typeof project.updatedBy === "object" ? serializeUser(project.updatedBy) : serializeId(project.updatedBy),
      lastActivityAt: project.lastActivityAt ? new Date(project.lastActivityAt).toISOString() : null,
      createdAt: project.createdAt ? new Date(project.createdAt).toISOString() : null,
      updatedAt: project.updatedAt ? new Date(project.updatedAt).toISOString() : null,
    }
  }

  const serializedProjects = projects.map(serializeProject)

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm uppercase tracking-wide text-muted-foreground">Manager dashboard</p>
            <h1 className="text-2xl font-semibold text-foreground">{currentEmployee?.name || "Manager"}</h1>
            <p className="text-sm text-muted-foreground">Employees reporting to you and your assigned work live here.</p>
          </div>
          <div className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground">
            {directReports.length} direct reports
          </div>
        </div>
      </div>

      <EmployeeDashboardPanel
        projects={serializedProjects}
        sessionUserId={session.user.id}
        directReports={directReports}
        isManager={true}
      />
    </div>
  )
}