import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth-options";
import { connectToDatabase } from "@/lib/mongodb";
import User from "@/lib/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectToDatabase();

  try {
    const vendors = await User.find({ role: "vendor" }).select("_id name email").lean();
    const mapped = (vendors || []).map((v) => ({ _id: v._id?.toString?.() || v._id, name: v.name, email: v.email }));
    return Response.json({ vendors: mapped });
  } catch (err) {
    return Response.json({ error: "Failed to load vendors" }, { status: 500 });
  }
}
