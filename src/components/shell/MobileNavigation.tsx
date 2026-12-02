import type { Area } from "../../app/navigation";
import { Dialog } from "../feedback/Dialog";
import { ProductMark, SidebarNavigation } from "./SidebarNavigation";

export interface MobileNavigationProps {
  area: Area;
  open: boolean;
  onClose: () => void;
}

/**
 * Navigation sheet below 900px: the shared Dialog anchored to the start edge, so the page
 * behind is inert, focus stays inside, Escape and the scrim close it, and focus returns to the
 * menu button. It shows exactly the same SidebarNavigation as the desktop sidebar.
 */
export function MobileNavigation({ area, open, onClose }: MobileNavigationProps) {
  return (
    <Dialog open={open} onClose={onClose} placement="start" title={<ProductMark area={area} />}>
      <SidebarNavigation area={area} onNavigate={onClose} />
    </Dialog>
  );
}
