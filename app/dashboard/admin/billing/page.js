import { requireAuth, isHrEmployee } from "@/lib/auth";
import BillingWorkspace from "@/components/billing/BillingWorkspace";
import { connectToDatabase } from "@/lib/mongodb";
import User from "@/lib/models/User";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminBillingPage() {
  const session = await requireAuth();

  await connectToDatabase();
  const currentUser = await User.findById(session.user.id).select("role employeeRole").lean();

  if (currentUser?.role !== "admin" && !isHrEmployee(currentUser)) {
    redirect("/dashboard");
  }

  return <BillingWorkspace mode="admin" />;
}