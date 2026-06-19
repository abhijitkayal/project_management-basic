"use client";

import { useEffect, useMemo, useState } from "react";
import EmployeeAttendancePanel from "@/components/attendance/EmployeeAttendancePanel";
import ProjectTimelineBoard from "@/components/projects/ProjectTimelineBoard";

export default function EmployeeDashboardPanel({ projects = [], sessionUserId, directReports = [], isManager = false }) {
  const [selectedProjectId, setSelectedProjectId] = useState("");

  const employeeProjects = useMemo(() => {
    return (projects || []).filter((p) => {
      const assigned = p.assignedEmployees || [];
      return assigned.some((a) => {
        if (!a) return false;
        if (typeof a === "string") return String(a) === String(sessionUserId);
        return String(a._id || a.id || a) === String(sessionUserId);
      });
    });
  }, [projects, sessionUserId]);

  const inProgress = useMemo(() => employeeProjects.find((p) => p.status === "in-progress") || employeeProjects[0] || null, [employeeProjects]);

  useEffect(() => {
    if (inProgress) setSelectedProjectId(inProgress._id || inProgress.id || "");
  }, [inProgress]);

  return (
    <div className="space-y-6">
      <EmployeeAttendancePanel />

      <div>
        <ProjectTimelineBoard
          role="employee"
          sessionUserId={sessionUserId}
          canEditTasks={true}
          project={employeeProjects.find((p) => (p._id || p.id) === selectedProjectId) || inProgress}
        />
      </div>

      <div className="rounded-lg border border-gray-200 bg-background  p-4 shadow-sm">
        <h3 className="text-lg font-semibold text-foreground mb-3">Projects Assigned</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="text-xs text-foreground uppercase">
                <th className="px-3 py-2">Project</th>
                <th className="px-3 py-2">Progress</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {employeeProjects.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-4 text-foreground">No projects assigned.</td>
                </tr>
              ) : (
                employeeProjects.map((p) => (
                  <tr key={p._id || p.id} className="border-t">
                    <td className="px-3 py-2 font-medium text-foreground">{p.title}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3">
                        <div className="w-full bg-gray-100 h-2 rounded overflow-hidden">
                          <div className="h-full bg-cyan-500" style={{ width: `${p.progress || 0}%` }} />
                        </div>
                        <span className="w-10 text-right text-xs text-foreground">{p.progress || 0}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-sm text-foreground">{p.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isManager ? (
        <div className="rounded-lg border border-gray-200 bg-background p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-foreground">Direct Reports</h3>
              <p className="text-sm text-muted-foreground">Employees assigned to your manager account.</p>
            </div>
            <span className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-foreground">
              {directReports.length} employees
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs text-foreground uppercase">
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Job Location</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {directReports.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-foreground">
                      No employees are assigned to you yet.
                    </td>
                  </tr>
                ) : (
                  directReports.map((employee) => (
                    <tr key={employee._id || employee.id} className="border-t">
                      <td className="px-3 py-2 font-medium text-foreground">
                        <div>{employee.name}</div>
                        <div className="text-xs text-muted-foreground">{employee.email}</div>
                      </td>
                      <td className="px-3 py-2 text-foreground">{employee.employeeRole || "-"}</td>
                      <td className="px-3 py-2 text-foreground capitalize">{employee.jobLocation || "-"}</td>
                      <td className="px-3 py-2 text-foreground">{employee.isActive === false ? "Inactive" : "Active"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
