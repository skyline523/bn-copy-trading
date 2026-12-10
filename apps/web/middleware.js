import { handleApi } from "./server/api-router.js";

export const config = {
  matcher: ["/api", "/api/:path*"],
};

export default function middleware(request) {
  return handleApi(request);
}
