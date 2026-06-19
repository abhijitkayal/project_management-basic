import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

const rolePathMap = {
  admin: "/dashboard/admin",
  client: "/dashboard/client",
  employee: "/dashboard/employee",
  vendor: "/dashboard/vendor",
};

function getDashboardRedirectPath(token) {
  if (token?.role === "employee" && token?.employeeRole === "Manager") {
    return "/dashboard/manager";
  }

  return rolePathMap[token?.role] || "/dashboard";
}

const authRoutes = new Set(["/login", "/forgot-password", "/reset-password", "/schedule"]);

const hrAllowedAdminRoutes = new Set(["/dashboard/admin/billing", "/dashboard/admin/quotation"]);

function canHrAccessAdminRoute(pathname, token) {
  return token?.role === "employee" && token?.employeeRole === "HR" && hrAllowedAdminRoutes.has(pathname);
}

function isProjectRoute(pathname) {
  return pathname.startsWith("/dashboard");
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  // Block access to sensitive API routes for all users
  const blockedApiRoutes = ["/api/messages", "/api/attendance", "/api/documents"];
  if (blockedApiRoutes.some((route) => pathname.startsWith(route))) {
    // Return 401 Unauthorized regardless of authentication status
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (pathname === "/login" && token) {
    return NextResponse.redirect(new URL(getDashboardRedirectPath(token), request.url));
  }

  if (pathname.startsWith("/dashboard") && !token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isPublicShareRoute = pathname.startsWith("/share/");

  if (!pathname.startsWith("/api") && !authRoutes.has(pathname) && !isPublicShareRoute && !isProjectRoute(pathname) && pathname !== "/") {
    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    return NextResponse.redirect(new URL(rolePathMap[token.role] || "/dashboard", request.url));
  }

  const isUsersApi = pathname.startsWith("/api/users");
  const isUsersListApi = pathname === "/api/users/list";
  const isUsersPatch = isUsersApi && request.method === "PATCH";

  if (isUsersApi && !token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isUsersApi && !isUsersListApi && !isUsersPatch && token?.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (pathname.startsWith("/dashboard/admin") && token?.role !== "admin" && !canHrAccessAdminRoute(pathname, token)) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (pathname.startsWith("/dashboard/manager")) {
    if (token?.role !== "employee" || token?.employeeRole !== "Manager") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  if (pathname.startsWith("/dashboard/client") && token?.role !== "client") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (pathname.startsWith("/dashboard/employee") && token?.role !== "employee") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (
    pathname.startsWith("/dashboard/employee") &&
    token?.role === "employee" &&
    token?.employeeRole === "Manager"
  ) {
    return NextResponse.redirect(new URL("/dashboard/manager", request.url));
  }

  if (pathname.startsWith("/dashboard/vendor") && token?.role !== "vendor") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (pathname === "/dashboard" && token?.role && rolePathMap[token.role]) {
    return NextResponse.redirect(new URL(getDashboardRedirectPath(token), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)"],
};
