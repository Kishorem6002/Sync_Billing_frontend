import { RouterProvider } from "react-router-dom";
import { router } from "./app/router";

/**
 * Application root. Providers (theme, toasts) wrap this in main.tsx. The session provider that
 * resolves the signed-in user is added in the authentication stage; until then every guard sees
 * the "not-connected" session state (src/auth/session-context.ts).
 */
export default function App() {
  return <RouterProvider router={router} />;
}
