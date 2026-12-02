import { LogOut, Menu, Moon, Sun, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Area } from "../../app/navigation";
import type { Crumb } from "../../app/route-handle";
import { cx } from "../../lib/cx";
import { useTheme } from "../../theme/theme-context";
import { useCurrentUser, useSessionActions } from "../../auth/session-context";
import { useToast } from "../feedback/toast-context";
import { IconButton } from "../ui/Button";
import { Dropdown } from "../ui/Dropdown";
import styles from "./ApplicationHeader.module.css";
import { Breadcrumbs } from "./Breadcrumbs";

/** One click switches between light and dark (same control as the sign-in page). Saved and applied before first paint. */
function ThemeMenu() {
  const { resolved, setPreference } = useTheme();
  const next = resolved === "dark" ? "light" : "dark";
  return <IconButton icon={resolved === "dark" ? Sun : Moon} label={`Switch to ${next} theme`} onClick={() => setPreference(next)} />;
}

/** Account menu: who is signed in, and Sign out (POST /auth/logout, then back to sign in). */
function AccountMenu() {
  const navigate = useNavigate();
  const user = useCurrentUser();
  const { signOut } = useSessionActions();
  const toast = useToast();
  return (
    <Dropdown
      align="end"
      header={
        <>
          <span className={styles.accountName}>{user.name}</span>
          <span className={styles.accountNote}>
            {user.email} · {user.role === "ADMIN" ? "Admin" : "Finance"}
          </span>
        </>
      }
      trigger={(p) => <IconButton {...p} icon={UserRound} label={`Account: ${user.name}`} className={styles.account} />}
      items={[
        {
          id: "sign-out",
          label: "Sign out",
          icon: LogOut,
          onSelect: () => {
            void signOut().then(() => {
              navigate("/login", { replace: true });
              toast.toast({ tone: "success", title: "You are signed out" });
            });
          },
        },
      ]}
    />
  );
}

export interface ApplicationHeaderProps {
  area: Area;
  crumbs: Crumb[];
  navigationOpen: boolean;
  onOpenNavigation: () => void;
}

/** Official sticky navbar inside the main column: breadcrumbs left, theme and account right. */
export function ApplicationHeader({ crumbs, navigationOpen, onOpenNavigation }: ApplicationHeaderProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={styles.wrap}>
      <div className={cx(styles.bar, scrolled && styles.scrolled)}>
        <IconButton
          icon={Menu}
          label="Open navigation"
          aria-haspopup="dialog"
          aria-expanded={navigationOpen}
          className={styles.menuButton}
          onClick={onOpenNavigation}
        />
        <div className={styles.crumbs}>
          <Breadcrumbs items={crumbs} />
        </div>
        <div className={styles.tools}>
          <ThemeMenu />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
